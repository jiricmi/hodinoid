{
  description = "Hodinoid dev shell";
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
      # Versions: node_modules/react-native/gradle/libs.versions.toml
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
      gradleOpts = [
        # The aapt2 Gradle downloads does not run on NixOS
        "-Dorg.gradle.project.android.aapt2FromMavenOverride=${sdk}/build-tools/37.0.0/aapt2"
        # React Native's Gradle plugin needs JDK 17, the build runs on 21; never download one.
        # Gradle reads these as Gradle properties only, a plain -D is ignored
        "-Dorg.gradle.project.org.gradle.java.installations.paths=${pkgs.jdk21.home},${pkgs.jdk17.home}"
        "-Dorg.gradle.project.org.gradle.java.installations.auto-download=false"
      ];
    in
    {
      devShells.x86_64-linux.default = pkgs.mkShell {
        packages = [
          pkgs.nodejs_24
          pkgs.jdk21
          pkgs.gh
          android.androidsdk
        ];
        ANDROID_HOME = sdk;
        ANDROID_SDK_ROOT = sdk;
        JAVA_HOME = pkgs.jdk21.home;
        GRADLE_OPTS = builtins.concatStringsSep " " gradleOpts;
        # No contact with Expo servers, both are needed (ADR 0001)
        EXPO_NO_TELEMETRY = "1";
        EXPO_OFFLINE = "1";
      };
    };
}
