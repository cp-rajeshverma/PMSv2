// Asks a model of Anthropic. The only file that knows its package, the keys and the network, and it has no rule (ADR-013).
// Another provider would get a function like "send" here.

const ADDRESS = 'https://api.anthropic.com'; // RULE-CFG-28: no setting changes it
const LONGEST = 10 * 60_000; // milliseconds for everything of one model (RULE-CFG-33)
const FOR_A_KEY = 10_000;
const FURTHER_ATTEMPTS = 2; // RULE-CFG-32. The package makes them only before an answer has begun
const NO_MONEY = ['enforced_spend_limit_reached', 'contract_spend_limit_reached'];
const ENDS = {
  end_turn: 'complete',
  max_tokens: 'too_long',
  model_context_window_exceeded: 'too_long',
  refusal: 'declined',
};
const silent = () => {};
// Also what the package would write by itself about an answer that it cannot read.
const NO_LOG = { error: silent, warn: silent, info: silent, debug: silent };

/** What an error before the answer means, in the words of the design. */
function endOf({ status, errorCode }) {
  if (status === 402 || NO_MONEY.includes(errorCode)) return 'account';
  if (status === 401 || status === 403) return 'key';
  if (status === undefined || [408, 409, 429].includes(status) || status >= 500) return 'no_answer';
  return 'wrong';
}

/** Tokens as the provider reports them. It names some of them first with the end of the answer. */
const withUsage = (tokens, usage) => {
  const found = {
    input: usage?.input_tokens,
    cache_write: usage?.cache_creation_input_tokens,
    cache_read: usage?.cache_read_input_tokens,
    output: usage?.output_tokens,
  };
  const given = Object.entries(found).filter(([, count]) => Number.isSafeInteger(count));
  if (given.length === 0) return tokens;
  return { ...{ input: 0, cache_write: 0, cache_read: 0, output: 0 }, ...tokens, ...Object.fromEntries(given) };
};

/**
 * keys: a map from the name of a variable to its key, of the start. Nobody else gets it (RULE-CFG-26).
 * address, longest: only a test gives its own. Gives { isSet, send, checkKey }.
 */
export function modelSender({ keys = new Map(), address = ADDRESS, longest = LONGEST }) {
  /** ask: called instead of fetch. */
  const clientFor = async (name, ask = fetch) => {
    // Only when somebody asks a model: loading it takes longer than everything else at a start.
    const { default: Anthropic } = await import('@anthropic-ai/sdk');
    return new Anthropic({
      ...{ apiKey: keys.get(name), baseURL: address, maxRetries: FURTHER_ATTEMPTS, timeout: longest, fetch: ask },
      ...{ logLevel: 'off', logger: NO_LOG },
      fetchOptions: { redirect: 'manual' }, // a key goes nowhere else
    });
  };

  return {
    /** Whether there is a key with this name. Nothing else about keys is known outside of this file. */
    isSet: (name) => keys.has(name),

    /**
     * Sends one prompt as one message, and waits for the whole answer. signal: ends it.
     * Gives { end: complete, too_long, declined, no_answer, account, key, wrong or broken, why: only for broken: time, stopped
     * or connection, text: what arrived, tokens: { input, cache_write, cache_read, output } or null, isReported: whether these
     * tokens are those of the whole answer, status, request: the number of the provider }. It never throws, because an error of
     * the package can hold the key.
     */
    async send({ key_name: name, model, prompt, effort, longest_answer: tokens, signal }) {
      const time = AbortSignal.timeout(longest);
      const stop = AbortSignal.any([signal, time]);
      // While the package waits for its next attempt nothing is on its way, so nothing can cost anything.
      let isOnTheWay = false;
      const ask = async (...given) => {
        isOnTheWay = true;
        const answer = await fetch(...given);
        isOnTheWay = answer.ok;
        return answer;
      };
      const found = { text: '', tokens: null, isReported: false, status: undefined, request: undefined };
      let reason;
      let hasBegun = false;
      try {
        const client = await clientFor(name, ask);
        const { data, request_id: request } = await client.messages
          .create(
            {
              ...{ model, max_tokens: tokens, stream: true, output_config: { effort } },
              messages: [{ role: 'user', content: prompt }],
            },
            { signal: stop },
          )
          .withResponse();
        found.request = request;
        hasBegun = true;
        let isOver = false;
        for await (const event of data) {
          if (event.type === 'message_start') found.tokens = withUsage(found.tokens, event.message.usage);
          if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') found.text += event.delta.text;
          if (event.type === 'message_delta') {
            reason = event.delta.stop_reason ?? reason;
            found.tokens = withUsage(found.tokens, event.usage);
          }
          if (event.type === 'message_stop') isOver = true;
        }
        if (isOver && reason && found.tokens) return { ...found, isReported: true, end: ENDS[reason] ?? 'wrong' };
      } catch (error) {
        const { status, errorCode } = error ?? {};
        const isStopped = stop.aborted && isOnTheWay;
        if (!hasBegun && !isStopped) {
          const end = stop.aborted ? 'no_answer' : endOf({ status, errorCode });
          return { ...found, status, request: found.request ?? error?.requestID ?? undefined, end };
        }
      }
      const why = signal.aborted ? 'stopped' : time.aborted ? 'time' : 'connection';
      return { ...found, end: 'broken', why };
    },

    /** Asks the provider for the description of one model. It costs nothing. Gives works, not_set, not_accepted, no_model or no_answer. */
    async checkKey(name, model) {
      if (!keys.has(name)) return 'not_set';
      try {
        const client = await clientFor(name);
        await client.models.retrieve(model, undefined, {
          ...{ maxRetries: 0, timeout: FOR_A_KEY, signal: AbortSignal.timeout(FOR_A_KEY) },
        });
        return 'works';
      } catch ({ status }) {
        return { 401: 'not_accepted', 403: 'not_accepted', 404: 'no_model' }[status] ?? 'no_answer';
      }
    },
  };
}
