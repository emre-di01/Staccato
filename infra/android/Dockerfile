# Build-Umgebung der Android-App (Node 22, JDK 21, Android SDK 36) – siehe docs/android.md
FROM eclipse-temurin:21-jdk-jammy
ARG CMDLINE_TOOLS=13114758
ENV ANDROID_HOME=/opt/android-sdk
ENV PATH=$PATH:$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools
RUN apt-get update && apt-get install -y --no-install-recommends unzip curl ca-certificates git \
 && curl -fsSL https://deb.nodesource.com/setup_22.x | bash - \
 && apt-get install -y --no-install-recommends nodejs && rm -rf /var/lib/apt/lists/*
RUN mkdir -p $ANDROID_HOME/cmdline-tools && cd /tmp \
 && curl -fsSLo t.zip https://dl.google.com/android/repository/commandlinetools-linux-${CMDLINE_TOOLS}_latest.zip \
 && unzip -q t.zip && mv cmdline-tools $ANDROID_HOME/cmdline-tools/latest && rm t.zip \
 && (yes | sdkmanager --licenses >/dev/null) \
 && sdkmanager --install "platform-tools" "platforms;android-36" "build-tools;36.0.0" "build-tools;35.0.0" >/dev/null \
 && chmod -R a+rwX $ANDROID_HOME
