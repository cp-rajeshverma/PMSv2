// How a text looks that a person typed.

/** Two that look the same are no reason to ask somebody: the server takes spaces and the like away. */
export const lookOfText = (text) =>
  text
    .normalize('NFC')
    .replace(/\p{Default_Ignorable_Code_Point}/gu, '')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .trim();
