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
                dir('terraform/local-lab') {
                    sh '''
                        echo "Initializing Terraform..."

                        terraform init -backend=false

                        echo "Validating Terraform configuration..."

                        terraform validate

                        echo "Terraform validation passed."
                    '''
                }
            }
        }

    }

    post {
        success {
            echo 'AIP CI pipeline completed successfully.'
        }

        failure {
            echo 'AIP CI pipeline failed. Check the stage logs.'
        }
    }
}
