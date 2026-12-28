/**
 * Asks something of a folder that can be on another computer. One that is switched off answers only after a long time.
 * While it is asked nobody asks again, because Node.js can wait for only a few files at the same time. Who comes after
 * the limit gets the error at once.
 */
export function withLimit(ask, milliseconds) {
  let asking;
  let isLate = false;
  return async () => {
    const error = new Error(`The folder did not answer within ${milliseconds / 1000} seconds`);
    error.isLate = true;
    if (isLate) throw error;
    asking ??= ask().finally(() => {
      asking = undefined;
      isLate = false;
    });
    let limit;
    const tooLong = new Promise((_, stop) => {
      limit = setTimeout(() => {
        isLate = true;
        stop(error);
      }, milliseconds);
    });
    try {
      return await Promise.race([asking, tooLong]);
    } finally {
      clearTimeout(limit);
    }
  };
}
