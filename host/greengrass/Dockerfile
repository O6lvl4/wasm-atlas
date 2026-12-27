# One Linux gateway: Debian 13 with systemd and AWS IoT Greengrass nucleus lite,
# from AWS's own package. No AWS account: components arrive by local deployment.
FROM debian:trixie-slim
COPY aws-greengrass-lite.deb /tmp/
# (The package's last two steps talk to a running systemd, which a build has not.)
RUN apt-get update && apt-get install -y --no-install-recommends systemd dbus ca-certificates python3-minimal python3-venv \
 && { dpkg --unpack /tmp/aws-greengrass-lite.deb; sed -i '/^systemctl reset-failed/d; /^systemctl daemon-reload/d' /var/lib/dpkg/info/aws-greengrass-lite.postinst; } \
 && apt-get install -y --no-install-recommends -f \
 && rm -rf /var/lib/apt/lists/* /tmp/*.deb \
 && systemctl mask systemd-udevd.service systemd-logind.service getty.target console-getty.service systemd-networkd.service systemd-resolved.service systemd-timesyncd.service
# AWS's IPC client, for item 105's forwarder.
RUN python3 -m venv /opt/ipc && /opt/ipc/bin/pip install --no-cache-dir -q awsiotsdk==1.24.0 && rm -rf /root/.cache
STOPSIGNAL SIGRTMIN+3
CMD ["/lib/systemd/systemd"]
