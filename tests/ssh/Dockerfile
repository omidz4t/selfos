# SelfOS introspect test server: SSH + fake systemd + listening ports.
# Credentials: root / root

FROM ubuntu:22.04

ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        openssh-server \
        iproute2 \
        procps \
        python3 \
        ca-certificates \
    && rm -rf /var/lib/apt/lists/*

RUN mkdir -p /var/run/sshd \
    && echo 'root:root' | chpasswd \
    && sed -i 's/#PermitRootLogin.*/PermitRootLogin yes/' /etc/ssh/sshd_config \
    && sed -i 's/#PasswordAuthentication.*/PasswordAuthentication yes/' /etc/ssh/sshd_config \
    && sed -i 's@session\s*required\s*pam_loginuid.so@session optional pam_loginuid.so@g' /etc/pam.d/sshd

COPY fake-systemctl.sh /usr/local/bin/systemctl
COPY entrypoint.sh /entrypoint.sh
RUN chmod +x /usr/local/bin/systemctl /entrypoint.sh

EXPOSE 22 80 8080

ENTRYPOINT ["/entrypoint.sh"]