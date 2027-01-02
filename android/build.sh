#!/bin/bash
set -euo pipefail
sdk=$(find "$ANDROID_HOME/platforms" -name android.jar | sort -V | tail -1)
export PATH="$(find "$ANDROID_HOME/build-tools" -name apksigner | sort -V | tail -1 | xargs dirname):$PATH"
echo "$sdk"; which apksigner d8 aapt
mkdir -p out build/{res/drawable,java,dex}
assets=$(mktemp -d build/mobile.XXXXXX)
find web -maxdepth 1 -type f -exec cp {} "$assets/" \;
cp web/icon-192.png build/res/drawable/icon.png
javac --release 8 -classpath "$sdk" -d build/java android/MainActivity.java android/TripGps.java android/DispatchAlerts.java android/Session.java
d8 --min-api 26 --lib "$sdk" --output build/dex build/java/pe/mototaxi/test/*.class
umask 077
store="$RUNNER_TEMP/motodriver.jks"
trap 'rm -f "$store"' EXIT
if [[ ${CHECK_ONLY:-} == yes ]]; then
 channel=ensayo099
 PASS=$(openssl rand -hex 24)
 export PASS
 keytool -genkeypair -alias pilot -keyalg RSA -keysize 3072 -validity 365 -keystore "$store" -storepass:env PASS -keypass:env PASS -dname "CN=MotoDriver 0.10.6 Ensayo"
else
 channel=piloto
 : "${ANDROID_KEYSTORE_BASE64:?Missing signing key}" "${PASS:?Missing password}"
 printf '%s' "$ANDROID_KEYSTORE_BASE64" | base64 -d > "$store"
 unset ANDROID_KEYSTORE_BASE64
fi
for role in passenger driver; do
 kind=dataSync; title=Pasajero; label="Moto Driver"
 if [ "$role" = driver ]; then kind=location; title=Conductor; label="Conductor Moto Driver"; java -Djava.awt.headless=true android/DriverIcon.java build/res/drawable/icon.png; fi
 cat >build/AndroidManifest.xml <<MANIFEST
<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="pe.mototaxi.$channel.$role" android:versionCode="25" android:versionName="0.10.6">
 <uses-sdk android:minSdkVersion="26" android:targetSdkVersion="35"/>
 <uses-permission android:name="android.permission.INTERNET"/>
 <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE"/>
 <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION"/>
 <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION"/>
 <uses-permission android:name="android.permission.USE_BIOMETRIC"/>
 <uses-permission android:name="android.permission.FOREGROUND_SERVICE"/>
 <uses-permission android:name="android.permission.POST_NOTIFICATIONS"/>
 <uses-permission android:name="android.permission.VIBRATE"/>
 $(if [ "$role" = driver ]; then echo '<uses-permission android:name="android.permission.FOREGROUND_SERVICE_LOCATION"/>'; else echo '<uses-permission android:name="android.permission.FOREGROUND_SERVICE_DATA_SYNC"/>'; fi)
 <application android:label="$label" android:icon="@drawable/icon" android:allowBackup="false" android:usesCleartextTraffic="false" android:theme="@android:style/Theme.Material.Light.NoActionBar">
  $(if [ "$role" = driver ]; then echo '<service android:name="pe.mototaxi.test.TripGps" android:exported="false" android:stopWithTask="true" android:foregroundServiceType="location"/>'; fi)
  <service android:name="pe.mototaxi.test.DispatchAlerts" android:exported="false" android:stopWithTask="false" android:foregroundServiceType="$kind"/>
  <activity android:name="pe.mototaxi.test.MainActivity" android:exported="true" android:configChanges="orientation|screenSize|smallestScreenSize|screenLayout|keyboardHidden" android:launchMode="singleTask" android:windowSoftInputMode="adjustResize">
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
 aapt package -f -M build/AndroidManifest.xml -S build/res -A "$assets" -I "$sdk" -F build/raw.apk
 (cd build/dex && zip -q ../raw.apk classes.dex)
 zipalign -f 4 build/raw.apk build/aligned.apk
 apk="out/Mototaxi-$title.apk"
 apksigner sign --ks "$store" --ks-key-alias pilot --ks-pass env:PASS --out "$apk" build/aligned.apk
 apksigner verify --verbose --print-certs "$apk"
 if aapt list "$apk" | grep "^assets/admin/"; then echo "Unexpected admin console"; exit 1; fi
 aapt dump badging "$apk" | grep "pe.mototaxi.$channel.$role"
done
(cd out && sha256sum *.apk >SHA256SUMS.txt)
