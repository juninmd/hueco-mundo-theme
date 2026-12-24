"use strict";

/**
 * Descobre o que a pessoa fez no Git comparando dois estados do HEAD ({ commit, name, ahead }).
 * O HEAD também muda em pull, reset, rebase e amend, e nada disso é um commit novo nem um push.
 * `isChild` responde (pode ser assíncrono) se o commit novo é filho direto do anterior.
 */
async function classifyGitChange(prev, next, isChild) {
  if (!prev || !next || !prev.name || !next.name) return null; // sem branch: HEAD solto, como no meio de um rebase
  if (next.name !== prev.name) return "branch";
  const known = typeof prev.ahead === "number" && typeof next.ahead === "number";
  if (next.commit === prev.commit) return known && prev.ahead > 0 && next.ahead === 0 ? "push" : null;
  if (!prev.commit || !next.commit) return null;
  // Um commit seu deixa a branch mais à frente do remoto. Um pull traz commits que o remoto já tinha.
  if (known && next.ahead <= prev.ahead) return null;
  return (await isChild(next.commit, prev.commit)) ? "commit" : null;
}

module.exports = { classifyGitChange };
