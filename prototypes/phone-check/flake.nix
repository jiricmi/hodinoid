{
  description = "PROTOTYPE: Expo local build check";
  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
  outputs =
    { nixpkgs, ... }:
    let
      pkgs = import nixpkgs {
        system = "x86_64-linux";
        config = {
          allowUnfree = true;
          android_sdk.accept_license = true;
        };
      };
      # Versions: react-native 0.88 gradle/libs.versions.toml
      android = pkgs.androidenv.composeAndroidPackages {
        platformVersions = [ "36" "37.0" ];
        buildToolsVersions = [ "37.0.0" "36.0.0" ];
        includeNDK = true;
        ndkVersions = [ "27.1.12297006" ];
        cmakeVersions = [ "3.22.1" ];
        includeEmulator = false;
        includeSystemImages = false;
      };
      sdk = "${android.androidsdk}/libexec/android-sdk";
    in
    {
      devShells.x86_64-linux.default = pkgs.mkShell {
        packages = [
          pkgs.nodejs_24
          pkgs.jdk21
          android.androidsdk
          pkgs.passt # pasta: private network namespace with --pcap
          pkgs.wireshark-cli
        ];
        ANDROID_HOME = sdk;
        ANDROID_SDK_ROOT = sdk;
        JAVA_HOME = pkgs.jdk21.home;
        GRADLE_OPTS = "-Dorg.gradle.project.android.aapt2FromMavenOverride=${sdk}/build-tools/37.0.0/aapt2";
      };
    };
}
