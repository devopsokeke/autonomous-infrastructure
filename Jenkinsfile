pipeline {
    agent any

    options {
        timestamps()
        disableConcurrentBuilds()
    }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
            }
        }

        stage('Environment Validation') {
            steps {
                sh '''
                    echo "Checking build environment..."

                    echo "Git version:"
                    git --version

                    echo "Java version:"
                    java -version

                    echo "Docker version:"
                    docker version --format '{{.Client.Version}}'

                    echo "Docker Compose version:"
                    docker compose version
                   
                    echo "Terraform version:"
                    terraform version
                '''
            }
        }

        stage('Project Validation') {
            steps {
                sh '''
                    echo "Validating AIP project structure..."

                    test -f README.md
                    test -f .gitignore
                    test -f jenkins/Dockerfile
                    test -f jenkins/compose.yaml

                    echo "All required project files are present."
                '''
            }
        }
        stage('Terraform Format Check') {
            steps {
                dir('terraform') {
                    sh '''
                        echo "Checking Terraform formatting..."

                        terraform fmt -check -recursive

                        echo "Terraform formatting check passed."
                    '''
                }
            }
        }
        stage('AI Agent Build and Test') {
            steps {
                sh '''#!/bin/bash
                    set -euo pipefail

                    BUILD_VOLUME="aip-agent-build-${BUILD_NUMBER}"

                    cleanup() {
                        docker volume rm "$BUILD_VOLUME" >/dev/null 2>&1 || true
                    }

                    trap cleanup EXIT

                    echo "Creating isolated AI agent build volume..."
                    docker volume create "$BUILD_VOLUME" >/dev/null

                    echo "Copying committed AI agent source into the build volume..."

                    git archive --format=tar HEAD services/ai-agent | \
                    docker run --rm -i \
                        --mount type=volume,source="$BUILD_VOLUME",target=/build \
                        node:24-bookworm-slim \
                        sh -c '
                            set -eu
                            tar -xf - -C /build --strip-components=2
                            chown -R 1000:1000 /build
                        '

                    echo "Installing AI agent dependencies..."

                    docker run --rm \
                        --user 1000:1000 \
                        --mount type=volume,source="$BUILD_VOLUME",target=/app \
                        --workdir /app \
                        node:24-bookworm-slim \
                        sh -c '
                            set -eu

                            npm ci

                            echo "Checking AI agent formatting..."
                            npm run format:check

                            echo "Building AI agent..."
                            npm run build

                            echo "Running AI agent tests..."
                            npm test
                        '

                    echo "AI agent build and tests passed."
                '''
            }
        }

stage('Terraform Validate') {
    steps {
        withCredentials([
            string(credentialsId: 'aws-aip-access-key-id', variable: 'AWS_ACCESS_KEY_ID'),
            string(credentialsId: 'aws-aip-secret-access-key', variable: 'AWS_SECRET_ACCESS_KEY')
        ]) {
            withEnv(['AWS_DEFAULT_REGION=us-east-1']) {
                dir('terraform/local-lab') {
                    sh '''
                        set +x

                        echo "Initializing Terraform with the remote S3 backend..."

                        terraform init -reconfigure -input=false

                        echo "Validating Terraform configuration..."

                        terraform validate

                        echo "Terraform validation passed."
                    '''
                }
            }
        }
    }
}


stage('Terraform Plan') {
    steps {
        withCredentials([
            string(credentialsId: 'aws-aip-access-key-id', variable: 'AWS_ACCESS_KEY_ID'),
            string(credentialsId: 'aws-aip-secret-access-key', variable: 'AWS_SECRET_ACCESS_KEY')
        ]) {
            withEnv(['AWS_DEFAULT_REGION=us-east-1']) {
                dir('terraform/local-lab') {
                    sh '''
                        set +x
                        set -o pipefail

                        echo "Generating development Terraform plan..."

                        terraform workspace select default

                        terraform plan \
                            -input=false \
                            -lock-timeout=30s \
                            -no-color | tee development-plan.txt

                        echo "Development Terraform plan completed."

                        echo "Selecting production workspace..."

                        terraform workspace select production

                        echo "Generating production Terraform plan..."

                        terraform plan \
                            -input=false \
                            -lock-timeout=30s \
                            -no-color \
                            -var-file=production.tfvars | tee production-plan.txt

                        echo "Production Terraform plan completed."
                    '''
                }
            }
        }
    }
}

    }
    post {
        success {
            archiveArtifacts(
                artifacts: 'terraform/local-lab/development-plan.txt,terraform/local-lab/production-plan.txt',
                fingerprint: true
            )
            echo 'AIP CI pipeline completed successfully.'
        }

        failure {
            echo 'AIP CI pipeline failed. Check the stage logs.'
        }
    }
}
