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
          program = "${pkgs.writeShellScript "cook-server" ''
            exec ${pkgs.lib.getExe pkgs.cook-cli} server "$@" recettes
          ''}";
        };
      });
    };
}
