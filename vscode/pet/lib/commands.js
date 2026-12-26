"use strict";

// Mesma regra do plugin do Claude Code (claude-code/hollowzinho/hooks/pet.ts): só reage ao que é mesmo build ou teste.
// Um `grep` sem resultado também sai com erro e não é problema. O ext-test confere que as duas listas são iguais.
const BUILD_RE =
  /\b(test|tests|jest|vitest|mocha|pytest|tox|rspec|phpunit|build|compile|tsc|webpack|vite|rollup|esbuild|make|cmake|gradle|gradlew|mvn|cargo|go\s+(?:test|build|vet)|dotnet\s+(?:test|build)|lint|eslint|ruff|mypy|ctest|bazel|typecheck|type-check)\b/i;
const NOT_BUILD = new Set(["git", "gh", "echo", "cat", "grep", "rg", "ls", "cd", "sed", "awk", "head", "tail", "curl", "wget", "mkdir", "rm", "cp", "mv", "touch", "which", "find", "printf", "pwd", "export", "source", "sleep", "kill", "tmux", "ps", "open", "code", "less", "tree", "diff"]);

/** Tira o que está entre aspas, para que `git commit -m "add test"` não pareça um teste. */
const unquote = (s) => s.replace(/"(?:[^"\\]|\\.)*"|'[^']*'|`[^`]*`/g, '""');

/** Diz se alguma parte da linha de comando é um build, teste ou verificação. */
function isBuildCommand(line) {
  return unquote(line)
    .split(/&&|\|\||;|\||\n/)
    .some((raw) => {
      const part = raw
        .trim()
        .replace(/^(?:[A-Za-z_][A-Za-z0-9_]*=\S*\s+)+/, "")
        .replace(/^(?:time|nice|sudo|exec)\s+/, "")
        .trim();
      const program = part.split(/\s+/)[0].replace(/^.*\//, "");
      return part !== "" && !NOT_BUILD.has(program) && BUILD_RE.test(part);
    });
}

module.exports = { isBuildCommand, BUILD_RE, NOT_BUILD };
