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
