import * as cdk from 'aws-cdk-lib';
import { FrontendHostingStack } from '../iac/frontendHostingStack';

const app = new cdk.App();

new FrontendHostingStack(app, 'FrontendHostingStack', {
  env: {
    account: process.env.AWS_ACCOUNT,
    region: process.env.AWS_REGION,
  },
});
