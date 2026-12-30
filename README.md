## RyderJets Web App

RyderJets is a logistics dispatch platform. This web app serves two roles:

- **Admins** (RyderJets team) — dispatch, vet drivers and vehicles, assign trips, oversee all clients.
- **Clients** (businesses) — sign up, create orders for their vendors, assign or request drivers, and track orders.

Drivers will use a separate app (future). Orders are either **Adhoc** (priced per trip) or **Dedicated** (priced per km between a start and end date, with a discount capped at 15%).

### Development

- `npm run dev` — run locally. Needs `amplify_outputs.json` (git-ignored); generate it from the deployed backend with
  `AWS_REGION=us-east-1 npx ampx generate outputs --app-id d3ipv45q76r4kq --branch main`
  (this points localhost at **production data**), or run `npx ampx sandbox` for a private backend.
- Pushing to `main` deploys backend and frontend via Amplify Hosting.

---

## AWS Amplify React+Vite Starter Template

This repository provides a starter template for creating applications using React+Vite and AWS Amplify, emphasizing easy setup for authentication, API, and database capabilities.

## Overview

This template equips you with a foundational React application integrated with AWS Amplify, streamlined for scalability and performance. It is ideal for developers looking to jumpstart their project with pre-configured AWS services like Cognito, AppSync, and DynamoDB.

## Features

- **Authentication**: Setup with Amazon Cognito for secure user authentication.
- **API**: Ready-to-use GraphQL endpoint with AWS AppSync.
- **Database**: Real-time database powered by Amazon DynamoDB.

## Deploying to AWS

For detailed instructions on deploying your application, refer to the [deployment section](https://docs.amplify.aws/react/start/quickstart/#deploy-a-fullstack-app-to-aws) of our documentation.

## Security

See [CONTRIBUTING](CONTRIBUTING.md#security-issue-notifications) for more information.

## License

This library is licensed under the MIT-0 License. See the LICENSE file.