
FROM jenkins/jenkins:lts-jdk25

USER root

# Install prerequisites and Docker's official signing key
RUN apt-get update && \
    apt-get install -y ca-certificates curl && \
    install -m 0755 -d /etc/apt/keyrings && \
    curl -fsSL https://download.docker.com/linux/debian/gpg \
      -o /etc/apt/keyrings/docker.asc && \
    chmod a+r /etc/apt/keyrings/docker.asc

# Add the Docker Debian repository
RUN . /etc/os-release && \
    echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] \
    https://download.docker.com/linux/debian ${VERSION_CODENAME} stable" \
    > /etc/apt/sources.list.d/docker.list

# Install Docker CLI, Compose and Buildx
RUN apt-get update && \
    apt-get install -y docker-ce-cli docker-compose-plugin docker-buildx-plugin && \
    apt-get clean && \
    rm -rf /var/lib/apt/lists/*

# Install Jenkins Docker Pipeline plugin
RUN jenkins-plugin-cli --plugins "docker-workflow"

USER jenkins
