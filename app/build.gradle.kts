plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.astetris.ensemble"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.astetris.ensemble"
        minSdk = 26
        targetSdk = 34
        versionCode = 6
        versionName = "2.3.1"
    }

    signingConfigs {
        create("ansanko") {
            storeFile = file("ansanko.keystore")
            storePassword = "ansanko_password"
            keyAlias = "ansanko_key"
            keyPassword = "ansanko_password"
        }
    }

    buildTypes {
        getByName("debug") {
            signingConfig = signingConfigs.getByName("ansanko")
        }
        getByName("release") {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("ansanko")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
}
