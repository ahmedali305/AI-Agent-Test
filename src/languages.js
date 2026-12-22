'use strict';
/* Universal language registry (v0.7.5): Ahmed — «يفهم جميع اللغات
   ويرن أي كود لأي لغة في العالم، مش لغات محددة». 100+ languages:
   aliases, file extension, interpreter/compiler command templates,
   install ids (winget/choco/brew/apt), Docker image and Judge0 id
   for the consent-only online fallback. Detection works from the
   fence tag first, then from code content heuristics. A language
   with no local runtime is never "unsupported": the runner offers
   install (approval), Docker/WSL, or online judge (consent). */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoLanguages = api;
})(typeof window !== 'undefined' ? window : null, function () {
  /* [id, name, ext, aliases, run[], compile[], install, docker, judge, kind]
     run/compile: candidate commands, {file} {exe} {dir} {base} {class}
     install: "winget|choco|brew|apt" (empty = none known) */
  const T = [
    ['javascript','JavaScript','js','js node mjs cjs nodejs ecmascript',['node {file}','deno run {file}','bun run {file}'],[],'OpenJS.NodeJS.LTS|nodejs-lts|node|nodejs','node:22-alpine',93,'code'],
    ['typescript','TypeScript','ts','ts tsx',['tsx {file}','ts-node {file}','deno run {file}','bun run {file}','node {dir}/main.js'],['tsc {file} --outDir {dir} --module commonjs --target es2022'],'OpenJS.NodeJS.LTS|nodejs-lts|node|nodejs','node:22-alpine',94,'code'],
    ['python','Python','py','py python3 py3',['py -3 -I {file}','python3 -I {file}','python -I {file}'],[],'Python.Python.3.12|python|python@3.12|python3','python:3.12-alpine',71,'code'],
    ['ruby','Ruby','rb','rb jruby',['ruby {file}'],[],'RubyInstallerTeam.Ruby.3.3|ruby|ruby|ruby','ruby:3.3-alpine',72,'code'],
    ['php','PHP','php','php7 php8',['php {file}'],[],'PHP.PHP.8.3|php|php|php-cli','php:8.3-cli-alpine',68,'code'],
    ['perl','Perl','pl','pl perl6 raku',['perl {file}','raku {file}'],[],'StrawberryPerl.StrawberryPerl|strawberryperl|perl|perl','perl:5-slim',85,'code'],
    ['lua','Lua','lua','lua5 luajit',['lua {file}','luajit {file}','lua5.4 {file}'],[],'DEVCOM.Lua|lua|lua|lua5.4','nickblah/lua:5.4-alpine',64,'code'],
    ['r','R','r','rscript',['Rscript {file}'],[],'RProject.R|R.Project|r|r-base','r-base:latest',98,'code'],
    ['julia','Julia','jl','jl',['julia {file}'],[],'Julialang.Julia|julia|julia|julia','julia:1.11',0,'code'],
    ['groovy','Groovy','groovy','gvy',['groovy {file}'],[],'Apache.Groovy|groovy|groovy|groovy','groovy:jdk21',88,'code'],
    ['scala','Scala','scala','sc scala3',['scala {file}','scala-cli run {file}'],['scalac {file} -d {dir}'],'VirtusLab.ScalaCLI|scala|scala|scala','sbtscala/scala-sbt:eclipse-temurin-21.0.5_11_1.10.7_3.6.3',81,'code'],
    ['kotlin','Kotlin','kt','kt kts kotlin-script',['kotlin {file}','kotlinc -script {file}'],['kotlinc {file} -include-runtime -d {dir}/app.jar'],'JetBrains.Kotlin|kotlin-compiler|kotlin|kotlin','zenika/kotlin:latest',78,'code'],
    ['java','Java','java','jdk jre',['java {file}'],['javac {file}'],'Microsoft.OpenJDK.21|openjdk|openjdk@21|default-jdk','eclipse-temurin:21-jdk-alpine',62,'code'],
    ['c','C','c','gcc clang c99 c11 c17',['{exe}'],['gcc {file} -o {exe} -lm','clang {file} -o {exe} -lm','cc {file} -o {exe} -lm'],'MSYS2.MSYS2|mingw|gcc|gcc','gcc:14',50,'code'],
    ['cpp','C++','cpp','c++ cc cxx cpp17 cpp20',['{exe}'],['g++ {file} -std=c++20 -o {exe}','clang++ {file} -std=c++20 -o {exe}'],'MSYS2.MSYS2|mingw|gcc|g++','gcc:14',54,'code'],
    ['csharp','C#','cs','c# cs dotnet csharp-script',['dotnet-script {file}','csi {file}'],['csc {file} -out:{exe}','mcs {file} -out:{exe}'],'Microsoft.DotNet.SDK.8|dotnet-sdk|dotnet-sdk|dotnet-sdk-8.0','mcr.microsoft.com/dotnet/sdk:8.0',51,'code'],
    ['fsharp','F#','fsx','f# fs fsharp',['dotnet fsi {file}'],[],'Microsoft.DotNet.SDK.8|dotnet-sdk|dotnet-sdk|dotnet-sdk-8.0','mcr.microsoft.com/dotnet/sdk:8.0',0,'code'],
    ['visualbasic','Visual Basic','vb','vb vbnet vbscript-net',['dotnet-script {file}'],['vbc {file} -out:{exe}'],'Microsoft.DotNet.SDK.8|dotnet-sdk|dotnet-sdk|dotnet-sdk-8.0','mcr.microsoft.com/dotnet/sdk:8.0',84,'code'],
    ['go','Go','go','golang',['go run {file}'],['go build -o {exe} {file}'],'GoLang.Go|golang|go|golang-go','golang:1.23-alpine',60,'code'],
    ['rust','Rust','rs','rs rustc cargo',['rust-script {file}'],['rustc {file} -o {exe}'],'Rustlang.Rustup|rust|rust|rustc','rust:1.83-alpine',73,'code'],
    ['swift','Swift','swift','swift5',['swift {file}'],['swiftc {file} -o {exe}'],'Swift.Toolchain|swift|swift|swift','swift:6.0',83,'code'],
    ['dart','Dart','dart','dartlang flutter',['dart run {file}','dart {file}'],['dart compile exe {file} -o {exe}'],'Google.DartSDK|dart-sdk|dart|dart','dart:stable',90,'code'],
    ['haskell','Haskell','hs','hs ghc runghc',['runghc {file}','runhaskell {file}'],['ghc {file} -o {exe}'],'Haskell.Haskell|haskell-stack|ghc|ghc','haskell:9.10',61,'code'],
    ['ocaml','OCaml','ml','ml ocamlscript',['ocaml {file}'],['ocamlc {file} -o {exe}'],'OCaml.OCaml|ocaml|ocaml|ocaml','ocaml/opam:latest',65,'code'],
    ['erlang','Erlang','erl','erl escript',['escript {file}'],['erlc {file}'],'Erlang.ErlangOTP|erlang|erlang|erlang','erlang:27-alpine',58,'code'],
    ['elixir','Elixir','exs','ex exs',['elixir {file}'],[],'Elixir.Elixir|elixir|elixir|elixir','elixir:1.18-alpine',57,'code'],
    ['clojure','Clojure','clj','clj cljs clojurescript',['clojure {file}','clj {file}','bb {file}'],[],'Clojure.Clojure|clojure|clojure|clojure','clojure:temurin-21-tools-deps',86,'code'],
    ['lisp','Common Lisp','lisp','cl commonlisp sbcl',['sbcl --script {file}','clisp {file}','ecl -shell {file}'],[],'|sbcl|sbcl|sbcl','daewok/lisp-devel:latest',55,'code'],
    ['scheme','Scheme','scm','scm racket guile chicken',['racket {file}','guile {file}','csi -s {file}','chez --script {file}'],[],'|racket|racket|racket','racket/racket:latest',79,'code'],
    ['prolog','Prolog','pl','prolog swipl gprolog',['swipl -q -s {file} -t main -t halt','gprolog --consult-file {file}'],[],'SWI-Prolog.SWI-Prolog|swi-prolog|swi-prolog|swi-prolog','swipl:latest',0,'code'],
    ['fortran','Fortran','f90','f90 f95 fortran90',['{exe}'],['gfortran {file} -o {exe}'],'MSYS2.MSYS2|mingw|gcc|gfortran','gcc:14',59,'code'],
    ['cobol','COBOL','cob','cob cbl gnucobol',['{exe}'],['cobc -x -free {file} -o {exe}'],'|gnucobol|gnu-cobol|gnucobol','gnucobol/gnucobol:latest',0,'code'],
    ['pascal','Pascal','pas','pas fpc delphi-pascal objectpascal',['{exe}'],['fpc {file} -o{exe}'],'|freepascal|fpc|fpc','frolvlad/alpine-fpc:latest',67,'code'],
    ['ada','Ada','adb','adb gnat',['{exe}'],['gnatmake {file} -o {exe}'],'|gnat|gnat|gnat','gnat/gnat:latest',0,'code'],
    ['d','D','d','dlang dmd ldc gdc',['rdmd {file}'],['dmd {file} -of={exe}','ldc2 {file} -of={exe}','gdc {file} -o {exe}'],'Dlang.DMD|dmd|dmd|gdc','dlanguage/dmd:latest',0,'code'],
    ['nim','Nim','nim','nimlang',['nim r {file}'],['nim c -o:{exe} {file}'],'Nim.Nim|nim|nim|nim','nimlang/nim:latest',0,'code'],
    ['crystal','Crystal','cr','cr crystallang',['crystal run {file}'],['crystal build {file} -o {exe}'],'CrystalLang.Crystal|crystal|crystal|crystal','crystallang/crystal:latest',0,'code'],
    ['zig','Zig','zig','ziglang',['zig run {file}'],['zig build-exe {file} -femit-bin={exe}'],'zig.zig|zig|zig|zig','euantorano/zig:latest',0,'code'],
    ['v','V','v','vlang',['v run {file}'],['v -o {exe} {file}'],'||v|','thevlang/vlang:latest',0,'code'],
    ['odin','Odin','odin','odinlang',['odin run {file} -file'],['odin build {file} -file -out:{exe}'],'Odin.Odin||odin|','odinlang/odin:latest',0,'code'],
    ['solidity','Solidity','sol','sol ethereum',['solc {file} --bin'],['solc {file} --bin -o {dir}'],'|solidity|solidity|solc','ethereum/solc:stable',0,'code'],
    ['move','Move','move','aptos sui-move',['move run {file}'],['move build'], '||move|','',0,'code'],
    ['sql','SQL','sql','sqlite mysql postgres postgresql plsql tsql',['sqlite3 :memory: ".read {file}"'],[],'SQLite.SQLite|sqlite|sqlite|sqlite3','keinos/sqlite3:latest',82,'code'],
    ['bash','Bash','sh','sh shell bash-script',['bash {file}','sh {file}'],[],'Git.Git|git|bash|bash','bash:5.2',46,'shell'],
    ['zsh','Zsh','zsh','zsh-script',['zsh {file}'],[],'|zsh|zsh|zsh','zshusers/zsh:latest',0,'shell'],
    ['fish','Fish','fish','fish-shell',['fish {file}'],[],'|fish|fish|fish','fishshell/fish:latest',0,'shell'],
    ['powershell','PowerShell','ps1','ps1 pwsh powershell7',['pwsh -File {file}','powershell -ExecutionPolicy Bypass -File {file}'],[],'Microsoft.PowerShell|powershell-core|powershell|powershell','mcr.microsoft.com/powershell:latest',0,'shell'],
    ['batch','Batch','bat','bat cmd batchfile',['cmd /c {file}'],[],'||||','',0,'shell'],
    ['awk','AWK','awk','gawk mawk',['awk -f {file}','gawk -f {file}'],[],'|gawk|gawk|gawk','alpine:latest',0,'code'],
    ['tcl','Tcl','tcl','tclsh expect',['tclsh {file}'],[],'ActiveState.ActiveTcl|activetcl|tcl-tk|tcl','',0,'code'],
    ['applescript','AppleScript','applescript','osascript',['osascript {file}'],[],'||||','',0,'code'],
    ['vbscript','VBScript','vbs','vbs wscript',['cscript //Nologo {file}'],[],'||||','',0,'code'],
    ['autohotkey','AutoHotkey','ahk','ahk',['AutoHotkey {file}','AutoHotkey64 {file}'],[],'AutoHotkey.AutoHotkey|autohotkey||','',0,'code'],
    ['matlab','MATLAB','m','matlab-script',['matlab -batch "run(\'{file}\')"','octave --no-gui {file}'],[],'MathWorks.MATLAB||octave|octave','',0,'code'],
    ['octave','Octave','m','gnu-octave',['octave --no-gui {file}'],[],'|octave|octave|octave','gnuoctave/octave:latest',66,'code'],
    ['wolfram','Wolfram','wl','mathematica wolfram-language',['wolframscript -file {file}'],[],'Wolfram.WolframEngine||wolfram-engine|','',0,'code'],
    ['sas','SAS','sas','sas-language',['sas {file}'],[],'||||','',0,'code'],
    ['stata','Stata','do','stata-do',['stata -b do {file}'],[],'||||','',0,'code'],
    ['assembly','Assembly','asm','asm nasm x86 arm',['{exe}'],['nasm -f elf64 {file} -o {dir}/main.o'],'NASM.NASM|nasm|nasm|nasm','',0,'code'],
    ['verilog','Verilog','v','systemverilog sv iverilog',['vvp {exe}'],['iverilog -o {exe} {file}'],'|iverilog|icarus-verilog|iverilog','',0,'code'],
    ['vhdl','VHDL','vhd','vhdl ghdl',['ghdl -r --std=08 {base}'],['ghdl -a --std=08 {file}'],'|ghdl|ghdl|ghdl','ghdl/ghdl:latest',0,'code'],
    ['glsl','GLSL','glsl','shader vertex fragment',['glslangValidator {file}'],['glslangValidator {file}'],'KhronosGroup.glslang|glslang|glslang|glslang-tools','',0,'code'],
    ['cuda','CUDA','cu','cuda-cpp nvcc',['{exe}'],['nvcc {file} -o {exe}'],'Nvidia.CUDA| cuda|','nvidia/cuda:12.6.0-devel-ubuntu24.04',0,'code'],
    ['objectivec','Objective-C','m','objc objective-c',['{exe}'],['clang {file} -o {exe} -lobjc'],'|llvm|llvm|clang','',0,'code'],
    ['vala','Vala','vala','vala-lang',['vala {file}'],['valac {file} -o {exe}'],'|vala|vala|valac','',0,'code'],
    ['smalltalk','Smalltalk','st','gst pharo',['gst {file}'],[],'|smalltalk|gnu-smalltalk|gnu-smalltalk','',0,'code'],
    ['elm','Elm','elm','elm-lang',['elm make {file} --output={dir}/index.html'],['elm make {file} --output={dir}/index.html'],'Elm.Elm|elm|elm|elm','',0,'code'],
    ['purescript','PureScript','purs','purs',['spago run'],['purs compile {file}'],'|purescript|purescript|purescript','',0,'code'],
    ['rescript','ReScript','res','rescript-lang',['rescript build'],['rescript build'],'OpenJS.NodeJS.LTS|nodejs-lts|node|nodejs','node:22-alpine',0,'code'],
    ['idris','Idris','idr','idris2',['idris2 {file}'],['idris2 {file} -o {exe}'],'|idris2|idris2|idris2','',0,'code'],
    ['lean','Lean','lean','lean4',['lean {file}'],[],'|lean|lean4|lean4','',0,'code'],
    ['coq','Coq','v','coqtop',['coqc {file}'],['coqc {file}'],'|coq|coq|coq','coqorg/coq:latest',0,'code'],
    ['apl','APL','apl','dyalog gnu-apl',['apl -f {file}','dyalog {file}'],[],'|gnu-apl|gnu-apl|apl','',0,'code'],
    ['j','J','ijs','jlang',['jconsole {file}'],[],'|j|j|j','',0,'code'],
    ['k','K','k','kdb q',['q {file}','k {file}'],[],'||||','',0,'code'],
    ['abap','ABAP','abap','sap-abap',[],[],'||||','',0,'code'],
    ['apex','Apex','cls','salesforce-apex',[],[],'Salesforce.CLI|salesforce-cli|salesforce-cli|','',0,'code'],
    ['rexx','REXX','rexx','regina-rexx',['rexx {file}','regina {file}'],[],'|regina-rexx|regina|regina-rexx','',0,'code'],
    ['pl1','PL/I','pli','pl/i pli',['{exe}'],['plic {file} -o {exe}'],'||||','',0,'code'],
    ['foxpro','FoxPro','prg','visual-foxpro xbase harbour',['harbour {file}'],[],'|harbour||harbour','',0,'code'],
    ['html','HTML','html','htm xhtml',[],[],'||||','',0,'markup'],
    ['css','CSS','css','stylesheet',[],[],'||||','',0,'markup'],
    ['scss','SCSS','scss','sass',['sass {file}'],['sass {file} {dir}/out.css'],'Sass.Sass|sass|sass|sass','',0,'markup'],
    ['less','Less','less','lesscss',['lessc {file}'],['lessc {file} {dir}/out.css'],'OpenJS.NodeJS.LTS|nodejs-lts|node|nodejs','node:22-alpine',0,'markup'],
    ['xml','XML','xml','xsd xsl svg',[],[],'||||','',0,'data'],
    ['json','JSON','json','json5 jsonc',[],[],'||||','',0,'data'],
    ['yaml','YAML','yml','yml',[],[],'||||','',0,'data'],
    ['toml','TOML','toml','toml-config',[],[],'||||','',0,'data'],
    ['markdown','Markdown','md','md mdown',[],[],'||||','',0,'markup'],
    ['latex','LaTeX','tex','tex bibtex',['pdflatex -interaction=nonstopmode -output-directory={dir} {file}','xelatex -interaction=nonstopmode -output-directory={dir} {file}'],['pdflatex -interaction=nonstopmode -output-directory={dir} {file}'],'MiKTeX.MiKTeX|miktex|mactex|texlive-full','texlive/texlive:latest',0,'markup'],
    ['graphql','GraphQL','graphql','gql',[],[],'||||','',0,'data'],
    ['protobuf','Protocol Buffers','proto','proto protobuf',['protoc --python_out={dir} {file}'],['protoc --python_out={dir} {file}'],'Google.Protobuf|protoc|protobuf|protobuf-compiler','',0,'data'],
    ['terraform','Terraform','tf','hcl terraform',['terraform validate'],['terraform init -backend=false'],'Hashicorp.Terraform|terraform|terraform|terraform','hashicorp/terraform:latest',0,'code'],
    ['dockerfile','Dockerfile','dockerfile','docker',[],[],'Docker.DockerDesktop|docker-desktop|docker|docker.io','docker:latest',0,'data'],
    ['makefile','Makefile','mk','make gnu-make',['make -f {file}'],[],'ezwinports.make|make|make|make','',0,'code'],
    ['cmake','CMake','cmake','cmake-script',['cmake -P {file}'],[],'Kitware.CMake|cmake|cmake|cmake','',0,'code'],
    ['vue','Vue','vue','vuejs',[],[],'OpenJS.NodeJS.LTS|nodejs-lts|node|nodejs','node:22-alpine',0,'markup'],
    ['jsx','JSX','jsx','react-jsx',[],[],'OpenJS.NodeJS.LTS|nodejs-lts|node|nodejs','node:22-alpine',0,'markup'],
    ['tsx','TSX','tsx','react-tsx',['tsx {file}'],[],'OpenJS.NodeJS.LTS|nodejs-lts|node|nodejs','node:22-alpine',0,'code'],
    ['svelte','Svelte','svelte','sveltejs',[],[],'OpenJS.NodeJS.LTS|nodejs-lts|node|nodejs','node:22-alpine',0,'markup'],
    ['astro','Astro','astro','astrojs',[],[],'OpenJS.NodeJS.LTS|nodejs-lts|node|nodejs','node:22-alpine',0,'markup'],
    ['reason','Reason','re','reasonml bucklescript',['bsc {file}'],['bsc {file}'],'OpenJS.NodeJS.LTS|nodejs-lts|node|nodejs','node:22-alpine',0,'code'],
    ['commonlisp','Common Lisp','lisp','cl sbcl clisp',['sbcl --script {file}','clisp {file}'],[],'|sbcl|sbcl|sbcl','daewok/lisp-devel:latest',55,'code'],
    ['racket','Racket','rkt','rkt',['racket {file}'],[],'|racket|racket|racket','racket/racket:latest',0,'code'],
    ['guile','Guile','scm','guile-scheme',['guile {file}'],[],'|guile|guile|guile','',0,'code'],
    ['fsharp-script','F# Script','fsx','fsx',['dotnet fsi {file}'],[],'Microsoft.DotNet.SDK.8|dotnet-sdk|dotnet-sdk|dotnet-sdk-8.0','mcr.microsoft.com/dotnet/sdk:8.0',0,'code'],
    ['csharp-script','C# Script','csx','csx',['dotnet-script {file}'],[],'Microsoft.DotNet.SDK.8|dotnet-sdk|dotnet-sdk|dotnet-sdk-8.0','mcr.microsoft.com/dotnet/sdk:8.0',0,'code'],
    ['kotlin-script','Kotlin Script','kts','kts',['kotlinc -script {file}','kotlin {file}'],[],'JetBrains.Kotlin|kotlin-compiler|kotlin|kotlin','zenika/kotlin:latest',0,'code'],
    ['groovy-script','Groovy Script','gvy','gvy',['groovy {file}'],[],'Apache.Groovy|groovy|groovy|groovy','groovy:jdk21',0,'code'],
    ['scala-script','Scala Script','sc','sc',['scala-cli run {file}','scala {file}'],[],'VirtusLab.ScalaCLI|scala|scala|scala','sbtscala/scala-sbt:eclipse-temurin-21.0.5_11_1.10.7_3.6.3',0,'code'],
    ['deno','Deno','ts','deno-ts',['deno run {file}'],[],'DenoLand.Deno|deno|deno|deno','denoland/deno:latest',0,'code'],
    ['bun','Bun','ts','bunjs',['bun run {file}'],[],'Oven.Bun|bun|oven-sh/bun/bun|bun','oven/bun:latest',0,'code'],
    ['node','Node.js','js','nodejs node-js',['node {file}'],[],'OpenJS.NodeJS.LTS|nodejs-lts|node|nodejs','node:22-alpine',93,'code'],
    ['raku','Raku','raku','perl6 rakudo',['raku {file}','rakudo {file}'],[],'Rakudo.Rakudo|rakudo|rakudo-star|rakudo','rakudo-star:latest',0,'code'],
    ['janet','Janet','janet','janet-lang',['janet {file}'],[],'|janet|janet|janet','',0,'code'],
    ['hy','Hy','hy','hylang',['hy {file}'],[],'Python.Python.3.12|python|python@3.12|python3','python:3.12-alpine',0,'code'],
    ['forth','Forth','fs','gforth forth-lang',['gforth {file}'],[],'|gforth|gforth|gforth','',0,'code'],
    ['factor','Factor','factor','factor-lang',['factor {file}'],[],'|factor|factor|factor','',0,'code'],
    ['io','Io','io','io-lang',['io {file}'],[],'|io|io|io','',0,'code'],
    ['red','Red','red','red-lang',['red {file}'],[],'|red|red|red','',0,'code'],
    ['rebol','REBOL','r','rebol-lang',['rebol {file}'],[],'|rebol|rebol|rebol','',0,'code'],
    ['self','Self','self','self-lang',['Self {file}'],[],'||||','',0,'code'],
    ['sml','Standard ML','sml','standard-ml smlnj mlton',['sml {file}'],['mlton {file} -output {exe}'],'|smlnj|smlnj|smlnj','',0,'code'],
    ['mercury','Mercury','m','mercury-lang',['{exe}'],['mmc --make {base}'],'|mercury|mercury|mercury','',0,'code'],
    ['oz','Oz','oz','mozart-oz',['ozengine {file}'],['ozc -x {file} -o {exe}'],'|mozart|mozart|mozart','',0,'code'],
    ['alice','Alice ML','aml','alice-ml',['alice {file}'],[],'||||','',0,'code'],
    ['clean','Clean','icl','clean-lang',['clm {base} -o {exe}'],['clm {base} -o {exe}'],'||||','',0,'code'],
    ['curry','Curry','curry','curry-lang',['pakcs {file}'],[],'||||','',0,'code'],
    ['agda','Agda','agda','agda-lang',['agda {file}'],['agda --compile {file}'],'|agda|agda|agda','',0,'code'],
    ['isabelle','Isabelle','thy','isabelle-theory',['isabelle build -D {dir}'],[],'|isabelle|isabelle|isabelle','',0,'code'],
    ['dafny','Dafny','dfy','dafny-lang',['dafny run {file}'],['dafny build {file}'],'Microsoft.Dafny|dafny|dafny|dafny','',0,'code'],
    ['fstar','F*','fst','fstar-lang',['fstar.exe {file}'],[],'|fstar|fstar|fstar','',0,'code'],
    ['whiley','Whiley','whiley','whiley-lang',['whiley run {file}'],[],'||||','',0,'code'],
    ['gosu','Gosu','gs','gosu-lang',['gosu {file}'],[],'|gosu|gosu|gosu','',0,'code'],
    ['xtend','Xtend','xtend','xtend-lang',[],['xtendc {file}'],'||||','',0,'code'],
    ['ceylon','Ceylon','ceylon','ceylon-lang',['ceylon run'],['ceylon compile {file}'],'|ceylon|ceylon|ceylon','',0,'code'],
    ['hack','Hack','hack','hhvm hack-lang',['hhvm {file}'],[],'|hhvm|hhvm|hhvm','hhvm/hhvm:latest',0,'code'],
    ['hacklang','Hack','php','hhvm',['hhvm {file}'],[],'|hhvm|hhvm|hhvm','hhvm/hhvm:latest',0,'code'],
    ['pawn','Pawn','pwn','pawn-lang',['{exe}'],['pawncc {file} -o{exe}'],'||||','',0,'code'],
    ['squirrel','Squirrel','nut','squirrel-lang',['sq {file}'],[],'|squirrel|squirrel|squirrel','',0,'code'],
    ['angelscript','AngelScript','as','angelscript-lang',[],[],'||||','',0,'code'],
    ['chai','ChaiScript','chai','chaiscript',['chai {file}'],[],'|chaiscript|chaiscript|chaiscript','',0,'code'],
    ['wren','Wren','wren','wren-lang',['wren_cli {file}'],[],'|wren|wren|wren','',0,'code'],
    ['gravity','Gravity','gravity','gravity-lang',['gravity {file}'],[],'|gravity|gravity|gravity','',0,'code'],
    ['terra','Terra','t','terra-lang',['terra {file}'],[],'|terra|terra|terra','',0,'code'],
    ['moonscript','MoonScript','moon','moonscript-lang',['moon {file}'],[],'|moonscript|moonscript|moonscript','',0,'code'],
    ['haxe','Haxe','hx','haxe-lang',['haxe --interp {file}'],['haxe -main {base} --interp'],'HaxeFoundation.Haxe|haxe|haxe|haxe','haxe:latest',0,'code'],
    ['openfl','OpenFL','hx','openfl-lang',[],[],'HaxeFoundation.Haxe|haxe|haxe|haxe','haxe:latest',0,'code'],
    ['na','N/A','txt','text plain',[],[],'||||','',0,'data'],
  ];
  const LANGS = T.map((r) => {
    const [winget, choco, brew, apt] = String(r[6] || '').split('|');
    return { id: r[0], name: r[1], ext: r[2],
      aliases: String(r[3] || '').split(/\s+/).filter(Boolean),
      run: r[4] || [], compile: r[5] || [],
      install: { winget: winget || '', choco: choco || '', brew: brew || '', apt: apt || '' },
      docker: r[7] || '', judge: r[8] || 0, kind: r[9] || 'code' };
  });
  const BY = new Map();
  for (const l of LANGS) {
    BY.set(l.id, l);
    for (const a of l.aliases) if (!BY.has(a)) BY.set(a, l);
  }
  function normalize(tag) {
    return String(tag || '').trim().toLowerCase()
      .replace(/^\./, '').replace(/\s+/g, '-');
  }
  function byTag(tag) { return BY.get(normalize(tag)) || null; }

  /* Content detection for unlabeled / mislabeled blocks. Scored
     heuristics; returns {lang, confidence} or null. */
  const HEURISTICS = [
    ['python', [/^\s*def\s+\w+\s*\(/m, /^\s*print\s*\(/m, /^\s*(import|from)\s+[\w.]+/m, /if\s+__name__\s*==/, /:\s*\n\s{4}\S/, /\belif\b/, /\bself\./]],
    ['javascript', [/\bconsole\.log\s*\(/, /\b(const|let|var)\s+\w+\s*=/, /=>\s*\{/, /\brequire\s*\(/, /\bfunction\s+\w+\s*\(/]],
    ['typescript', [/\binterface\s+\w+\s*\{/, /:\s*(string|number|boolean)\b/, /\benum\s+\w+/, /<T>\s*\(/]],
    ['java', [/public\s+class\s+\w+/, /System\.out\.println/, /public\s+static\s+void\s+main/]],
    ['csharp', [/using\s+System\s*;/, /Console\.WriteLine/, /namespace\s+[\w.]+/]],
    ['cpp', [/#include\s*<iostream>/, /std::/, /\bcout\s*<</, /using\s+namespace\s+std/]],
    ['c', [/#include\s*<(stdio|stdlib|string)\.h>/, /\bprintf\s*\(/, /\bint\s+main\s*\(/]],
    ['go', [/^\s*package\s+main/m, /\bfunc\s+main\s*\(/, /fmt\.Print/]],
    ['rust', [/\bfn\s+main\s*\(/, /\bprintln!\s*\(/, /\blet\s+mut\b/, /impl\s+\w+\s+for/]],
    ['php', [/<\?php/, /\$\w+\s*=/, /\becho\s+\$\w+/]],
    ['ruby', [/\bputs\s+/, /\bend\s*$/m, /\bdef\s+\w+.*\n.*\bend\b/s, /require_relative/]],
    ['swift', [/\bimport\s+Foundation\b/, /\bfunc\s+\w+\([^)]*\)\s*->/, /\bvar\s+\w+\s*:\s*String/]],
    ['kotlin', [/\bfun\s+main\s*\(/, /\bval\s+\w+\s*=/, /println\s*\(/]],
    ['scala', [/\bobject\s+\w+\s+extends\s+App/, /\bdef\s+main\s*\(args:\s*Array\[String\]\)/]],
    ['haskell', [/^\s*main\s*::\s*IO\s*\(\)/m, /\bputStrLn\b/, /^\s*module\s+\w+/m]],
    ['sql', [/^\s*SELECT\b/i, /\bSELECT\b[\s\S]*\bFROM\b/i, /\bCREATE\s+TABLE\b/i, /\bINSERT\s+INTO\b/i]],
    ['html', [/<!DOCTYPE\s+html/i, /<html[\s>]/i, /<div[\s>]/i, /<body[\s>]/i]],
    ['css', [/[.#][\w-]+\s*\{[^}]*:[^}]*\}/, /\b(display|color|margin|padding)\s*:/]],
    ['bash', [/^#!\/bin\/(bash|sh)/, /\becho\s+["$]/, /\bif\s+\[\s/, /\$\{?\w+\}?/]],
    ['powershell', [/\$\w+\s*=/, /\bWrite-Host\b/, /\bGet-\w+\b/, /\bparam\s*\(/]],
    ['r', [/<-\s/, /\blibrary\s*\(\w+\)/, /\bdata\.frame\s*\(/]],
    ['lua', [/\blocal\s+\w+\s*=/, /\bfunction\s+\w+\s*\([^)]*\)[\s\S]*\bend\b/, /\bprint\s*\(/]],
    ['perl', [/^\s*use\s+strict/m, /\bmy\s+\$\w+/, /\bsub\s+\w+\s*\{/]],
    ['erlang', [/-module\s*\(/, /-export\s*\(/, /io:format\s*\(/]],
    ['elixir', [/\bdefmodule\s+[\w.]+/, /\bIO\.puts\b/, /\bdef\s+\w+.*\bdo\b/]],
    ['clojure', [/\(defn\s+\w+/, /\(ns\s+[\w.]+/, /\(println\s/]],
    ['dart', [/\bvoid\s+main\s*\(\)/, /\bimport\s+'dart:/, /\bprint\s*\(/]],
    ['groovy', [/\bdef\s+\w+\s*=/, /\bprintln\s+["']/, /class\s+\w+\s*\{/]],
    ['julia', [/\bfunction\s+\w+\([^)]*\)[\s\S]*\bend\b/, /\bprintln\s*\(/, /using\s+\w+/]],
    ['fortran', [/\bprogram\s+\w+/i, /\bimplicit\s+none\b/i, /\bwrite\s*\(\*,\*\)/i]],
    ['cobol', [/\bIDENTIFICATION\s+DIVISION\b/i, /\bPROCEDURE\s+DIVISION\b/i, /\bDISPLAY\b/i]],
    ['pascal', [/\bprogram\s+\w+\s*;/i, /\bbegin\b[\s\S]*\bend\./i, /\bwriteln\s*\(/i]],
    ['solidity', [/\bpragma\s+solidity\b/, /\bcontract\s+\w+\s*\{/, /\bmapping\s*\(/]],
    ['zig', [/\bconst\s+std\s*=\s*@import\("std"\)/, /\bpub\s+fn\s+main\b/]],
    ['nim', [/\becho\s+["']/, /\bproc\s+\w+\s*\(/, /\bimport\s+std\//]],
    ['crystal', [/\bputs\s+["']/, /\bdef\s+\w+[\s\S]*\bend\b/, /require\s+["']/]],
    ['d', [/\bimport\s+std\.stdio\s*;/, /\bwriteln\s*\(/, /\bvoid\s+main\s*\(\)/]],
    ['ada', [/\bwith\s+Ada\.Text_IO\s*;/i, /\bprocedure\s+\w+\s+is\b/i, /Put_Line\s*\(/]],
    ['prolog', [/^\w+\([^)]*\)\s*:-/m, /\bwrite\s*\([^)]*\)\s*,\s*nl\b/]],
    ['lisp', [/\(defun\s+\w+/, /\(format\s+t\s/, /\(setq\s+\w+/]],
    ['scheme', [/\(define\s+\(?\w+/, /\(display\s/, /\(lambda\s*\(/]],
    ['ocaml', [/\blet\s+(\w+\s+)+=/, /\bprint_endline\b/, /;;/]],
    ['fsharp', [/\blet\s+main\b/, /\bprintfn\s+"/, /\[<EntryPoint>\]/]],
    ['visualbasic', [/\bModule\s+\w+/i, /Console\.WriteLine/, /\bDim\s+\w+\s+As\b/i]],
    ['assembly', [/\bsection\s+\.text\b/i, /\bmov\s+(rax|eax|ebx),/i, /\bglobal\s+_start\b/i]],
    ['verilog', [/\bmodule\s+\w+\s*\([\s\S]*\bendmodule\b/, /\balways\s*@/, /\bassign\s+\w+\s*=/, /\bwire\s+\w+\s*;/]],
    ['latex', [/\\documentclass/, /\\begin\{document\}/, /\\section\{/]],
    ['json', [/^\s*\{[\s\S]*"[^"]+"\s*:/]],
    ['yaml', [/^\w[\w-]*:\s+\S/m, /^\s*-\s+\w+:/m]],
    ['xml', [/^\s*<\?xml/, /<\w+[^>]*>[\s\S]*<\/\w+>/]],
    ['markdown', [/^#{1,6}\s+\S/m, /\[[^\]]+\]\([^)]+\)/]],
  ];
  function detect(code) {
    const text = String(code || '');
    if (!text.trim()) return null;
    let best = null;
    for (const [id, patterns] of HEURISTICS) {
      let score = 0;
      for (const re of patterns) if (re.test(text)) score += 1;
      if (score && (!best || score > best.score)) best = { id, score };
    }
    if (!best) return null;
    const lang = BY.get(best.id);
    return lang ? { lang, confidence: Math.min(1, 0.45 + best.score * 0.2), score: best.score } : null;
  }
  /* Resolve fence tag + content. Explicit known tag wins; unknown
     tag falls back to content; no tag uses content. */
  function resolve(tag, code) {
    const tagged = byTag(tag);
    if (tagged && normalize(tag) !== 'code' && normalize(tag) !== 'text') {
      return { lang: tagged, source: 'tag', confidence: 1 };
    }
    const found = detect(code);
    if (found) return { lang: found.lang, source: 'content', confidence: found.confidence };
    if (tagged) return { lang: tagged, source: 'tag', confidence: 0.5 };
    return { lang: null, source: 'unknown', confidence: 0,
      tag: normalize(tag) || '' };
  }
  function guidance(lang, platform) {
    if (!lang) return 'Unknown language: add a language tag (```python) or tell Nemo the language name — any existing language is supported once identified.';
    const parts = [];
    const mgr = platform === 'win32'
      ? (lang.install.winget ? 'winget install --id ' + lang.install.winget + ' -e'
        : lang.install.choco ? 'choco install ' + lang.install.choco + ' -y' : '')
      : platform === 'darwin'
        ? (lang.install.brew ? 'brew install ' + lang.install.brew : '')
        : (lang.install.apt ? 'sudo apt install ' + lang.install.apt : '');
    if (mgr) parts.push('Install ' + lang.name + ': ' + mgr);
    if (lang.docker) parts.push('Or Docker image: ' + lang.docker);
    if (platform === 'win32') parts.push('Or run inside WSL if installed.');
    if (lang.judge) parts.push('Or online judge (your code is sent to Judge0 — only with your consent).');
    if (!parts.length) parts.push('No local runtime found for ' + lang.name + ' and no known installer — install its official toolchain, then restart Nemo.');
    return parts.join('\n');
  }
  return { LANGS, byTag, detect, resolve, guidance, normalize,
    count: LANGS.length };
});
