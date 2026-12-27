{
  description = "Formally verified deduction-only 1-Star Star Battle puzzle engine and web demo in Lean 4";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixpkgs-unstable";
    flake-parts.url = "github:hercules-ci/flake-parts";
    treefmt-nix.url = "github:numtide/treefmt-nix";
    leanfran.url = "github:conao3/lean-leanfran/v0.23.0";
    leanfran.inputs.nixpkgs.follows = "nixpkgs";
    leankeel.url = "github:conao3/rust-leankeel";
    leankeel.inputs.nixpkgs.follows = "nixpkgs";
  };

  outputs =
    inputs@{ flake-parts, ... }:
    flake-parts.lib.mkFlake { inherit inputs; } {
      systems = [
        "x86_64-linux"
        "aarch64-darwin"
      ];

      imports = [ inputs.treefmt-nix.flakeModule ];

      perSystem =
        {
          pkgs,
          lib,
          self',
          system,
          ...
        }:
        {
          packages = {
            default = self'.packages.pekopuzzle-verify;

            pekopuzzle-verify = pkgs.stdenv.mkDerivation {
              name = "pekopuzzle-verify";
              src = lib.fileset.toSource {
                root = ./.;
                fileset = lib.fileset.unions [
                  ./Pekopuzzle
                  ./Pekopuzzle.lean
                  ./VerifyCli.lean
                  ./lake-manifest.json
                  ./lakefile.toml
                  ./lean-toolchain
                ];
              };
              nativeBuildInputs = [ pkgs.lean4 ];
              buildPhase = ''
                runHook preBuild
                lake build --wfail
                runHook postBuild
              '';
              installPhase = ''
                runHook preInstall
                install -Dm755 .lake/build/bin/pekopuzzle-verify $out/bin/pekopuzzle-verify
                runHook postInstall
              '';
              meta = {
                description = "Native Lean verifier for 1-Star Star Battle boards";
                license = lib.licenses.asl20;
                mainProgram = "pekopuzzle-verify";
              };
            };

            web = pkgs.buildNpmPackage {
              name = "pekopuzzle-web";
              src = ./web;
              nodejs = pkgs.nodejs_24;
              npmDepsHash = "sha256-jhKJJeH3LHDv4mcAyq/KcVbRCTZZPSDHmkRmQx4bwMQ=";
              installPhase = ''
                runHook preInstall
                cp -r dist $out
                runHook postInstall
              '';
              meta.license = lib.licenses.asl20;
            };
          };

          checks = {
            inherit (self'.packages) pekopuzzle-verify web;
          };

          devShells.default = pkgs.mkShell {
            packages = with pkgs; [
              lean4
              gcc
              nodejs_24
              git
              gnumake
              inputs.leanfran.packages.${system}.default
              (inputs.leankeel.packages.${system}.default.overrideAttrs { doCheck = false; })
            ];
          };

          treefmt.programs.nixfmt.enable = true;
        };
    };
}
