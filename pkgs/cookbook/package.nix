{
  runCommand,
  cook-cli,
  nodejs,
}:
runCommand "cookbook"
  {
    nativeBuildInputs = [
      cook-cli
      nodejs
    ];
  }
  ''
    export HOME=$TMPDIR
    node --test ${./.}/build.test.mjs
    node ${./.}/build.mjs ${../../recettes} $out
  ''
