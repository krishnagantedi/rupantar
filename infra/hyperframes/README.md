# HyperFrames render stack (AWS Lambda)

Premium AI videos are rendered by HyperFrames (HTML to video) on AWS Lambda in Mumbai (ap-south-1).

1. In AWS IAM, create a user `rupantar-deployer` with the inline policy in `deployer-policy.json`, and an access key.
   Add it to the GitHub repo's Actions secrets as `AWS_DEPLOY_KEY_ID` and `AWS_DEPLOY_SECRET`.
2. Run the "Deploy renderer" workflow (Actions tab). Its summary shows the bucket name and state machine ARN.
3. In AWS IAM, create a user `rupantar-render` with the inline policy in `caller-policy.json`, and an access key.
   Add to Vercel (Production, Sensitive): `HF_AWS_KEY_ID`, `HF_AWS_SECRET`, `HF_REGION=ap-south-1`,
   `HF_BUCKET` and `HF_STATE_MACHINE` from step 2.

To remove everything: run the workflow with "destroy", then delete the bucket by hand.
