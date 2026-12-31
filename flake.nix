{
  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixpkgs-unstable";

  outputs =
    { nixpkgs, ... }:
    let
      forAllSystems =
        f:
        nixpkgs.lib.genAttrs nixpkgs.lib.systems.flakeExposed (system: f nixpkgs.legacyPackages.${system});
    in
    {
      devShells = forAllSystems (pkgs: {
        default = pkgs.mkShell {
          packages = [
            pkgs.cook-cli
            pkgs.nodejs
          ];
        };
      });
      packages = forAllSystems (pkgs: {
        default = pkgs.callPackage ./pkgs/cookbook/package.nix { };
      });
      apps = forAllSystems (pkgs: {
        default = {
          type = "app";
          program = pkgs.lib.getExe (
            pkgs.writeShellApplication {
              name = "cookbook-serve";
              runtimeInputs = [
                pkgs.cook-cli
                pkgs.live-server
                pkgs.nodejs
                pkgs.watchexec
              ];
              text = ''
                out=$(mktemp -d)
                pids=()
                trap 'kill "''${pids[@]}" 2>/dev/null || true; rm -rf "$out"' EXIT
                ln -s /dev/null "$out/sw.js"
                build=(node pkgs/cookbook/build.mjs recettes "$out")
                "''${build[@]}"
                watchexec --postpone --on-busy-update queue -w recettes -w pkgs/cookbook -- "''${build[@]}" &
                pids+=($!)
                live-server --hard --host 127.0.0.1 --port 9080 "$@" "$out" &
                pids+=($!)
                wait -n
              '';
            }
          );
        };
      });
    };
}
