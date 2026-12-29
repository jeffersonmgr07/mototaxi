#!/bin/bash
set -euo pipefail
sdk=$(find "$ANDROID_HOME/platforms" -name android.jar | sort -V | tail -1)
export PATH="$(find "$ANDROID_HOME/build-tools" -name apksigner | sort -V | tail -1 | xargs dirname):$PATH"
echo "$sdk"; which apksigner d8 aapt
mkdir -p out build/{res/drawable,java,dex}
cp web/icon-192.png build/res/drawable/icon.png
javac --release 8 -classpath "$sdk" -d build/java android/MainActivity.java
d8 --min-api 26 --lib "$sdk" --output build/dex build/java/pe/mototaxi/test/*.class
# Ephemeral testing key, never distributed. Both APKs belong to one test build.
keytool -genkeypair -alias pilot -keyalg RSA -keysize 3072 -validity 3650 -keystore "$RUNNER_TEMP/test.jks" -storepass "$PASS" -keypass "$PASS" -dname "CN=Mototaxi Pilot"
for role in passenger driver; do
 title=Pasajero
 if [ "$role" = driver ]; then title=Conductor; fi
 cat >build/AndroidManifest.xml <<MANIFEST
<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="pe.mototaxi.piloto.$role" android:versionCode="5" android:versionName="0.5.0">
 <uses-sdk android:minSdkVersion="26" android:targetSdkVersion="35"/>
 <uses-permission android:name="android.permission.INTERNET"/>
 <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION"/>
 <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION"/>
 <uses-permission android:name="android.permission.USE_BIOMETRIC"/>
 <application android:label="MotoDriver $title · Prueba" android:icon="@drawable/icon" android:allowBackup="false" android:usesCleartextTraffic="false" android:theme="@android:style/Theme.Material.Light.NoActionBar">
  <activity android:name="pe.mototaxi.test.MainActivity" android:exported="true" android:launchMode="singleTask" android:windowSoftInputMode="adjustResize">
   <intent-filter><action android:name="android.intent.action.MAIN"/><category android:name="android.intent.category.LAUNCHER"/></intent-filter>
   <intent-filter>
    <action android:name="android.intent.action.VIEW"/>
    <category android:name="android.intent.category.DEFAULT"/>
    <category android:name="android.intent.category.BROWSABLE"/>
    <data android:scheme="pe.mototaxi.$role" android:host="auth" android:path="/callback"/>
   </intent-filter>
  </activity>
 </application>
</manifest>
MANIFEST
 aapt package -f -M build/AndroidManifest.xml -S build/res -A web -I "$sdk" -F build/raw.apk
 (cd build/dex && zip -q ../raw.apk classes.dex)
 zipalign -f 4 build/raw.apk build/aligned.apk
 apk="out/Mototaxi-$title.apk"
 apksigner sign --ks "$RUNNER_TEMP/test.jks" --ks-pass env:PASS --out "$apk" build/aligned.apk
 apksigner verify --verbose --print-certs "$apk"
 aapt dump badging "$apk" | grep "pe.mototaxi.piloto.$role"
done
(cd out && sha256sum *.apk >SHA256SUMS.txt)
