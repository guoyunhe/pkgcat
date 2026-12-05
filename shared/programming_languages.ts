export const programmingLanguages = [
  { code: 'assembly', name: 'Assembly' },
  { code: 'bash', name: 'Bash' },
  { code: 'c', name: 'C' },
  { code: 'clojure', name: 'Clojure' },
  { code: 'cobol', name: 'COBOL' },
  { code: 'cpp', name: 'C++' },
  { code: 'csharp', name: 'C#' },
  { code: 'd', name: 'D' },
  { code: 'dart', name: 'Dart' },
  { code: 'elixir', name: 'Elixir' },
  { code: 'elm', name: 'Elm' },
  { code: 'erlang', name: 'Erlang' },
  { code: 'fortran', name: 'Fortran' },
  { code: 'fsharp', name: 'F#' },
  { code: 'go', name: 'Go' },
  { code: 'groovy', name: 'Groovy' },
  { code: 'haskell', name: 'Haskell' },
  { code: 'java', name: 'Java' },
  { code: 'javascript', name: 'JavaScript' },
  { code: 'julia', name: 'Julia' },
  { code: 'kotlin', name: 'Kotlin' },
  { code: 'lua', name: 'Lua' },
  { code: 'matlab', name: 'MATLAB' },
  { code: 'objective-c', name: 'Objective-C' },
  { code: 'ocaml', name: 'OCaml' },
  { code: 'perl', name: 'Perl' },
  { code: 'php', name: 'PHP' },
  { code: 'prolog', name: 'Prolog' },
  { code: 'python', name: 'Python' },
  { code: 'r', name: 'R' },
  { code: 'ruby', name: 'Ruby' },
  { code: 'rust', name: 'Rust' },
  { code: 'scala', name: 'Scala' },
  { code: 'scheme', name: 'Scheme' },
  { code: 'shell', name: 'Shell' },
  { code: 'solidity', name: 'Solidity' },
  { code: 'sql', name: 'SQL' },
  { code: 'swift', name: 'Swift' },
  { code: 'typescript', name: 'TypeScript' },
  { code: 'vala', name: 'Vala' },
  { code: 'visual-basic', name: 'Visual Basic' },
  { code: 'zig', name: 'Zig' },
] as const

export function isProgrammingLanguageCode(code: string) {
  return findProgrammingLanguage(code) !== undefined
}

export function findProgrammingLanguage(code: string) {
  return programmingLanguages.find((language) => language.code === code)
}

const languagesWithoutIcons = new Set(['assembly', 'd', 'scheme', 'shell', 'sql'])

export function programmingLanguageIcon(code: string) {
  if (!isProgrammingLanguageCode(code) || languagesWithoutIcons.has(code)) return undefined
  return `/icons/programming-languages/${code}.svg`
}
