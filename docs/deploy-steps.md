# Deploy steps

How the owner puts Budget Builder online, and runs it after. Claude never does any of these steps and never sees a key.

This file is public. Never add a real key, address, project ID or email to it. Words in capitals, such as `YOUR-APP`, are placeholders.

Use Safari and your own terminal. Each command sits in its own block, so copy one at a time. If a setting has moved, search the dashboard for its name.

## Before you start

- The launch check (#126) is closed, and Part 1 of the [hosted checklist](hosted-checklist.md) passes.
- `main` is green on GitHub.

## Go live

### 1. Open the Vercel project page

1. On GitHub, delete every branch you no longer need. Update the rest from `main`, so each one has `vercel.json`. Before you first push a branch that's only on your Mac, update it from `main` too.
2. In Vercel, on the Hobby plan, click **Add New**, then **Project**.
3. Import the `budget-builder` repo. Give Vercel access to this repo only.
4. Leave the framework and build settings as they are.
5. Don't click **Deploy** yet. The address goes online as soon as you do.

### 2. Find the region

1. In the Supabase dashboard, open Project Settings, then **General**, and find the project's region.
2. In [Vercel's region list](https://vercel.com/docs/regions), find the closest one. Note its code, which looks like `abc1`.

You set it in step 3, because Vercel shows the setting only once the project exists.

### 3. Set the two keys, then deploy

1. In Supabase, open the project and click **Connect**. You need the project's URL and its **publishable** key, which starts with `sb_publishable_`. If there's no publishable key yet, create one under Project Settings, then **API Keys**.
2. On the Vercel project page, under **Environment Variables**, add both. If it asks for a type, choose **Config**, because both values are public:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
3. Never add a secret key, a service role key or the database password.
4. Click **Deploy** and wait for it to finish. Your app's address is now `https://YOUR-APP.vercel.app`.
5. Make the whole site private while you check it. Open Settings, then **Deployment Protection**. Set **Vercel Authentication** to **All Deployments** and click **Save**. Pass: in a Safari private window, your app's address asks for a Vercel login.
6. Open Settings, then **Environment Variables**. Set both variables to **Production** only.
7. Open Settings, then **Functions**. Set the function region to the one from step 2 and click **Save**.
8. Open **Deployments**, open the newest one's menu and select **Redeploy**. A region or variable change applies only to a new deployment.

The keys go in before the first build, because the build writes them into the app.

### 4. Tell Supabase the address

1. In Supabase, open Authentication, then **URL Configuration**.
2. Set **Site URL** to `https://YOUR-APP.vercel.app`.
3. **Redirect URLs** holds only that address: add it if it's missing. Remove any `localhost` entry and any entry with `*`.
4. Click **Save**.

### 5. Check that a branch doesn't deploy

The name has a slash on purpose, because that's what the setting has to cover. The branch starts from what's already on GitHub, so a commit that's only on your Mac can't go public with it.

```sh
git fetch origin
```

```sh
git switch --no-track -c chore/no-deploy-check origin/main
```

The next commit must be empty, because this repo is public. Check that nothing is waiting to be committed. Pass: this prints nothing. If it prints a file name, stop here.

```sh
git diff --cached --name-only
```

```sh
git commit --allow-empty -m "chore: check that a branch doesn't deploy"
```

```sh
git push -u origin HEAD
```

Wait 2 minutes, then open **Deployments** in Vercel. Pass: nothing is listed for `chore/no-deploy-check`. If something is, delete that deployment and stop here until it's fixed.

Then delete the branch:

```sh
git push origin --delete chore/no-deploy-check
```

```sh
git switch main
```

```sh
git branch -D chore/no-deploy-check
```

Now run Part 2 of the [hosted checklist](hosted-checklist.md#part-2-supabase-and-vercel-at-go-live). The site is still private, so leave G5, G9 and G10 for last. When every other check passes, open Settings, then **Deployment Protection**, set **Vercel Authentication** to **Standard Protection** and click **Save**. The app is public from that moment. Run G9 straight away, then G5 and G10. If G6 needs its check by hand, do that now too.

Then run the smoke test in #72.

Never click Vercel's authorize link on someone else's pull request. The repo is public, so anyone can open one, and that link would build their code in your project.

### 6. Only for an empty Supabase project

Skip this if your accounts and categories are already there. You need it only for a new project with no data and no backup to restore.

If the app isn't online yet, do items 1 to 5 before step 1 of this page. Part 1 of the hosted checklist can't pass on an empty project, so run it at item 8, not before you start.

1. Close signups first, because a new project starts with them open. Do S3 and S4 of the [hosted checklist](hosted-checklist.md#s3-signups-closed) on this project.
2. Run the migrations with the commands in step 7, from `main`, with this project's ID. The dry run lists every migration, not only one. Run every command there, `unset` included. There's no pull request to merge.
3. In Supabase, open Authentication, then **Users**, and create your user. Leave **Auto confirm user?** on.
4. Open the [setup template](../supabase/setup-template.sql) and copy the whole file. There's nothing to fill in.
5. In the **SQL Editor**, start a new query, paste, and click **Run**. Pass: no error, and the `categories` table holds sixteen rows. If it stops with an error, nothing was added, and the message says why.
6. If the app already runs on another project, do items 2 to 5 of step 10 to switch it over.
7. Log in to the app. It has you set up an authenticator app, then asks for your countries. Then you add your accounts there. The Overview stays empty until you import a statement.
8. Run Part 1 of the [hosted checklist](hosted-checklist.md#part-1-supabase-before-go-live) on this project.

## After go-live

### Put the app in your Dock

It opens in a window of its own, with no terminal, and always shows the version that's live.

Add it while you're logged out, and log in inside it. Otherwise Safari copies its login to it. The two would then share one session, and that can log you out of both.

1. In Safari, open your app's address. If the Overview shows, click **Log Out**, then open the address again. Pass: the public intro shows.
2. Choose **File**, then **Add to Dock**. Click **Add**. Pass: the Dock shows the app's icon, a ring with one slice lifted out.
3. Open it from the Dock and log in. Pass: the Overview opens, with no address bar. Quit it and open it again. Pass: you're still logged in.
4. On an iPhone, open the address in Safari, also logged out. Tap **Share**, then **Add to Home Screen**. Open it from there and log in. Import stays on the Mac.

**Log Out** logs you out everywhere, on every device and in Safari as well.

To take it off the Mac, drag it to the Trash from the **Applications** folder inside your home folder. Your rows stay.

### 7. Run a migration

Merging to `main` ships. So a pull request with a migration waits until you've run that migration on hosted. Each migration must also work with the code that's already live.

Take a backup from Settings before you start, if you want one. Don't take one between the migration and the new deployment. The app is older than its database then, and a backup usually gives no file.

From the pull request's branch, in your own terminal. First make sure your copy is the one on GitHub, so hosted gets the same migration that merges:

```sh
git pull --ff-only
```

```sh
git status
```

Pass: it says your branch is up to date, and lists nothing under `supabase/`. Then:

```sh
npx supabase@2.122.0 login
```

```sh
npx supabase@2.122.0 link --project-ref YOUR-PROJECT-ID
```

```sh
read -rs "SUPABASE_DB_PASSWORD?Database password: "
```

```sh
export SUPABASE_DB_PASSWORD
```

The dry run changes nothing. Check that it lists only the migration you expect:

```sh
npx supabase@2.122.0 db push --linked --dry-run
```

```sh
npx supabase@2.122.0 db push --linked
```

```sh
unset SUPABASE_DB_PASSWORD
```

Open the live app and check that it still works. Then merge the pull request, and open **Deployments** in Vercel. Pass: a new production deployment appears within a few minutes and finishes. If none does, the live app is still the old version.

### 8. Restore a paused project

Follow [Paused project](hosted-checklist.md#paused-project) in the hosted checklist.

### 9. Roll back a bad deploy

Follow [Roll back a bad deploy](hosted-checklist.md#roll-back-a-bad-deploy) in the hosted checklist.

### 10. Switch the app to another Supabase project

You need this after restoring a backup into a new project, or after step 6. Until you finish, the live app still uses the old project.

1. On the new project, do S3 and S4 of the [hosted checklist](hosted-checklist.md#s3-signups-closed), so signups are closed.
2. In Vercel, open Settings, then **Environment Variables**. Change both variables to the new project's URL and publishable key, from its **Connect** button. Change them together, for **Production** only.
3. If the new project is in another region, find the closest Vercel region as in step 2, and set it as in step 3.
4. Open **Deployments**, open the newest one's menu and select **Redeploy**. The old deployment keeps the old keys.
5. On the new project, do step 4, so Supabase knows the app's address.
6. If you used off switch A, turn the site back on now, or the app refuses your login too: delete the "Off switch" rule and publish again.
7. Log in to the app and set up your authenticator app when it asks. Pass: Overview shows the rows you expect.
8. Run Part 1 of the [hosted checklist](hosted-checklist.md#part-1-supabase-before-go-live) on the new project, then G1, G4 and G8.

Don't roll back to a deployment from before the switch: it would use the old project again.
