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
        { pkgs, system, ... }:
        {
          devShells.default = pkgs.mkShell {
            packages = with pkgs; [
              lean4
              gcc
              nodejs_24
              git
              gnumake
              inputs.leanfran.packages.${system}.default
              inputs.leankeel.packages.${system}.default
            ];
          };

          treefmt.programs.nixfmt.enable = true;
        };
    };
}
