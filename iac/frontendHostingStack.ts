import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as nodejs from 'aws-cdk-lib/aws-lambda-nodejs';
import * as logs from 'aws-cdk-lib/aws-logs';
import { CorsHttpMethod, HttpApi, HttpMethod } from '@aws-cdk/aws-apigatewayv2-alpha';
import { HttpLambdaIntegration } from '@aws-cdk/aws-apigatewayv2-integrations-alpha';

export class FrontendHostingStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    const lambdaLogGroup = new logs.LogGroup(this, 'LambdaLogGroup', {
      logGroupName: '/aws/lambda/FrontendHostingStack-StaticSiteHandlerFunction',
      retention: logs.RetentionDays.ONE_WEEK,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    // Serves frontend/dist out of the Lambda's own deployment package
    // instead of S3 + CloudFront — CloudFront needs an account verification
    // this AWS account doesn't have yet ("Access denied ... Your account
    // must be verified before you can add new CloudFront resources").
    // API Gateway's default execute-api domain gives HTTPS for free, which
    // is all getUserMedia (camera access) actually needs.
    //
    // Requires `npm run build:frontend` (or `npm run deploy`, which does
    // both) to have populated frontend/dist before synth — afterBundling
    // copies whatever is there into the Lambda package alongside the handler.
    const staticSiteHandlerLambda = new nodejs.NodejsFunction(this, 'StaticSiteHandlerFunction', {
      runtime: lambda.Runtime.NODEJS_20_X,
      entry: 'src/lambda/staticSiteHandler.ts',
      handler: 'handler',
      logGroup: lambdaLogGroup,
      timeout: cdk.Duration.seconds(10),
      memorySize: 256,
      bundling: {
        commandHooks: {
          beforeBundling: () => [],
          beforeInstall: () => [],
          afterBundling: (inputDir: string, outputDir: string) => [
            `mkdir -p ${outputDir}/public`,
            `cp -r ${inputDir}/frontend/dist/* ${outputDir}/public/`,
          ],
        },
      },
    });

    const httpApi = new HttpApi(this, 'FrontendHttpApi', {
      apiName: 'ReadingFrontendGateway',
      corsPreflight: {
        allowOrigins: ['*'],
        allowMethods: [CorsHttpMethod.GET, CorsHttpMethod.HEAD],
      },
    });

    const staticSiteIntegration = new HttpLambdaIntegration('StaticSiteIntegration', staticSiteHandlerLambda);

    httpApi.addRoutes({ path: '/', methods: [HttpMethod.GET], integration: staticSiteIntegration });
    httpApi.addRoutes({ path: '/{proxy+}', methods: [HttpMethod.GET], integration: staticSiteIntegration });

    new cdk.CfnOutput(this, 'SiteUrl', {
      value: httpApi.apiEndpoint ?? 'Gateway init failed',
      description: 'HTTPS URL the camera client should be opened at.',
    });
  }
}
