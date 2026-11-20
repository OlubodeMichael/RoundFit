module.exports = {
  expo: {
    name: "RoundFit",
    slug: "roundfit",
    owner: "roundfit-llc",
    version: "1.0.0",
    orientation: "portrait",
    scheme: "roundfit",
    userInterfaceStyle: "automatic",
    newArchEnabled: true,
    // Bare workflow cannot resolve `{ policy: "appVersion" }`. Keep this string
    // equal to `version` so OTA updates only reach matching binaries. Bump both
    // together whenever native code or a native dependency changes.
    // "-storekit2": RevenueCat's native SDK was swapped for expo-iap in build 25, so
    // an OTA built against the old runtime must never reach this binary. Keep it
    // distinct from earlier builds even though `version` is still 1.0.0.
    runtimeVersion: "1.0.0-storekit2",
    updates: {
      url: "https://u.expo.dev/ff296c21-4562-4829-8c02-65d0c9bbe22f",
    },
    ios: {
      // Bump with `npm run version:bump` — it syncs the watch app, watch
      // widget and Live Activity extension too, which App Store Connect
      // requires to carry identical versions to the host app.
      buildNumber: "25",
      supportsTablet: false,
      infoPlist: {
        NSHealthShareUsageDescription:
          "RoundFit reads your health data to track steps, workouts, and active calories so you never have to log them manually.",
        NSHealthUpdateUsageDescription:
          "RoundFit can write body weight and nutrition entries to Apple Health to keep everything in sync.",
        NSCameraUsageDescription:
          "Allow RoundFit to access your camera to take photos of meals and log food.",
        NSMicrophoneUsageDescription:
          "Allow RoundFit to access your microphone for video when logging meals.",
        ITSAppUsesNonExemptEncryption: false,
      },
      bundleIdentifier: "co.roundfit.app",
      icon: {
        light: "./assets/icons/ios-light.png",
        dark: "./assets/icons/ios-dark.png",
        tinted: "./assets/icons/ios-tinted.png",
      },
    },
    android: {
      adaptiveIcon: {
        backgroundColor: "#E6F4FE",
        foregroundImage: "./assets/images/android-icon-foreground.png",
        backgroundImage: "./assets/images/android-icon-background.png",
        monochromeImage: "./assets/images/android-icon-monochrome.png",
      },
      edgeToEdgeEnabled: true,
      predictiveBackGestureEnabled: false,
      permissions: [
        "android.permission.CAMERA",
        "android.permission.RECORD_AUDIO",
      ],
      package: "co.roundfit.app",
    },
    web: {
      output: "static",
      favicon: "./assets/images/favicon.png",
    },
    plugins: [
      "@react-native-community/datetimepicker",
      "expo-router",
      "expo-audio",
      "expo-apple-authentication",
      [
        "@kingstinct/react-native-healthkit",
        {
          NSHealthShareUsageDescription:
            "RoundFit reads your health data to track steps, workouts, and active calories so you never have to log them manually.",
          NSHealthUpdateUsageDescription:
            "RoundFit can write body weight and nutrition entries to Apple Health to keep everything in sync.",
        },
      ],
      [
        "expo-splash-screen",
        {
          image: "./assets/icons/splash-icon-dark.png",
          imageWidth: 200,
          resizeMode: "contain",
          backgroundColor: "#ffffff",
          dark: {
            backgroundColor: "#000000",
            image: "./assets/icons/splash-icon-dark.png",
          },
        },
      ],
      [
        "expo-camera",
        {
          cameraPermission: "Allow RoundFit to access your camera",
          microphonePermission: "Allow RoundFit to access your microphone",
          recordAudioAndroid: true,
          barcodeScannerEnabled: true,
        },
      ],
      [
        "expo-image-picker",
        {
          photosPermission:
            "Allow RoundFit to choose a profile photo from your library.",
          cameraPermission: "Allow RoundFit to take a photo for your profile.",
        },
      ],
      "expo-secure-store",
      [
        "expo-notifications",
        {
          icon: "./assets/icons/ios-light.png",
          color: "#F97316",
          defaultChannel: "reminders",
        },
      ],
      "./plugins/withWorkoutLiveActivity",
      // StoreKit 2 (interim, RevenueCat paused). See STOREKIT2_PLAN.md.
      "expo-iap",
    ],
    experiments: {
      typedRoutes: true,
      reactCompiler: true,
    },
    extra: {
      router: {},
      eas: {
        projectId: "ff296c21-4562-4829-8c02-65d0c9bbe22f",
      },
      posthogProjectToken: process.env.POSTHOG_PROJECT_TOKEN,
      posthogHost: process.env.POSTHOG_HOST,
      supabaseUrl: process.env.SUPABASE_URL,
      supabaseAnonKey: process.env.SUPABASE_ANON_KEY,
      apiUrl: process.env.API_URL,
      apiKey: process.env.API_KEY,
      // RevenueCat keys removed while it is paused (STOREKIT2_PLAN.md). The EAS env
      // vars REVENUECAT_IOS_KEY / REVENUECAT_TEST_STORE_KEY are left in place, unused.
    },
  },
};
