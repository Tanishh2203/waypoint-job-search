# Put Waypoint on your own server

Works on any Ubuntu 24.04 or 26.04 server with a public address. The clicks below are for AWS. Names on the AWS pages can differ a little.

**Before you start**

- AWS gives its free plan and credit once per person. On another account it can charge its normal prices, about $13 a month for this server.
- Never press **Upgrade** or **Continue to activation**.
- If Supabase says the `waypoint` project is paused, open it and press **Resume project**.
- Keep Waypoint suspended on Render, and do not delete it before step 3 is done: you need a value from it.

## 1. Create the server (AWS website)

1. Open the AWS Console and search for **EC2**. If it sends you back to the Projects page, servers are not available in that account. Stop here.
2. Press **Launch instance**.
3. Name: `waypoint`.
4. Under **Quick Start** choose **Ubuntu**, then **Ubuntu Server 24.04 LTS** or **26.04 LTS**. It should say "Free tier eligible".
5. Instance type: `t3.micro`.
6. Key pair: **Create new key pair**, name `waypoint`, type `.pem`. The file goes to your Downloads folder. Keep it private.
7. Network settings: allow SSH from **My IP**, allow **HTTPS** and allow **HTTP**.
8. Storage: `20` GiB.
9. Press **Launch instance**.

## 2. Give it a fixed address (AWS website)

1. In EC2, open **Network & Security → Elastic IPs**.
2. Press **Allocate Elastic IP address**, then **Allocate**.
3. Select it, choose **Actions → Associate Elastic IP address**, pick the `waypoint` instance and press **Associate**.
4. Write the address down. It looks like `203.0.113.7`. Use your own in the next steps.

## 3. Install Waypoint (Terminal on the Mac, in the Waypoint folder)

**Fresh start** gives the server its own database. Your profile, résumé, answers, board connections and the jobs you applied to, saved or made a résumé for come along. All other old jobs stay behind, and lists that still show them do not bring them back:

```sh
bash deploy/install-on-server.sh 203.0.113.7 ~/Downloads/waypoint.pem --fresh
```

It asks for one value from Render → `waypoint-engine` → **Environment**: `DATABASE_URL`. What you paste stays hidden. It is used once to read your details, then deleted from the server. The old database is not changed. The installation takes several minutes and ends with "Waypoint answers at https://…". Your new access key is then on the clipboard: paste it into your password manager.

**Keep everything** goes on with the old database and all its jobs. Leave out `--fresh`. It also asks for `WAYPOINT_CLOUD_ACCESS_KEY`. Never let Render and the server run on that database at the same time: they overwrite each other.

## 4. Connect the website and the Chrome Helper

Use the address from step 3, and the folder Chrome loads the Helper from:

```sh
node deploy/use-engine.mjs https://203-0-113-7.sslip.io /path/to/helper-folder
```

```sh
npm run deploy:vercel
```

## 5. Check

Open the website and sign in with Google, or with the access key on `/owner`. See that your profile and applications are there. Then press **Get new jobs**.

## 6. Sign in with Google (optional)

Sign in to Waypoint and open **More → Account → Sign in with Google**. It shows the address that Google needs and where to paste the Client ID. Creating the client is free. Only the Google account that you link there can open your workspace. The access key keeps working as a spare.

## 7. Let other people use it (optional)

1. Open **More → Account → Other people**, enter an e-mail address for questions, and press **Open Waypoint to others**. Everybody can see that address on the privacy page.
2. Send people the address of the website. They press **Continue with Google** and get a private Waypoint of their own.
3. If Google tells somebody that the app is still being tested, open [Google's Audience page](https://console.cloud.google.com/auth/audience) and press **Publish app**.

What to know:

- There are 50 places. To change that, add for example `WAYPOINT_MOST_PEOPLE=100` to `waypoint/cloud.env` on the server and run step 3 again. Look at the memory of the server first.
- **Close to new people** stops new accounts. Those who joined keep theirs.
- Your mailbox, keys, server browser and settings stay yours alone. Other people apply through the Helper in their own Chrome, or on the employer's page.
- The server costs the same with no visitors and with fifty. It costs more only if you choose a bigger one, or if a T3 server in "unlimited" mode stays busy for a long time.

## Later

- **Update the server:** run the command of step 3 again, without `--fresh`. It keeps the saved settings and your data. Then run `npm run deploy:vercel`.
- **Step 3 cannot reach the server:** your home address may have changed. In EC2, open the instance → **Security** → its security group → **Edit inbound rules** and set SSH to **My IP** again.
- **Stop paying or using credit:** terminate the instance **and** release the Elastic IP address. An unused address also costs money.
- **Backup:** the server keeps a copy of its database for each of the last seven days in `/var/lib/waypoint/backups`. They are on the same disk, so they do not help if the server is deleted. After a fresh start the data is only on this server. Download **Account → Export workspace** now and then, and always before you delete the server or the AWS plan ends.
- **Go back to Render:** stop the server first, then resume the service in Render and run step 4 with its address.
