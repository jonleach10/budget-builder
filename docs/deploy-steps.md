# Deploy steps

How the owner puts Budget Builder online, and runs it after. Claude never does any of these steps and never sees a key.

This file is public. Never add a real key, address, project ID or email to it. Words in capitals, such as `YOUR-APP`, are placeholders.

Use Safari and your own terminal. Each command sits in its own block, so copy one at a time. If a setting has moved, search the dashboard for its name.

## Before you start

- The launch check (#126) is closed, and Part 1 of the [hosted checklist](hosted-checklist.md) passes.
- `main` is green on GitHub.

## Go live

### 1. Open the Vercel project page

1. On GitHub, delete every branch you no longer need. Update the rest from `main`, so each one has `vercel.json`.
2. In Vercel, on the Hobby plan, click **Add New**, then **Project**.
3. Import the `budget-builder` repo. Give Vercel access to this repo only.
4. Leave the framework and build settings as they are.
5. Don't click **Deploy** yet. The app is public as soon as you do.

### 2. Find the region

1. In the Supabase dashboard, open Project Settings, then **General**, and find the project's region.
2. In [Vercel's region list](https://vercel.com/docs/regions), find the closest one. Note its code, which looks like `abc1`.

You set it in step 3, because Vercel shows the setting only once the project exists.

### 3. Set the two keys, then deploy

1. In Supabase, open Project Settings, then **API Keys**. You need the project's URL and its **publishable** key.
2. On the Vercel project page, under **Environment Variables**, add both:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
3. Never add a secret key, a service role key or the database password.
4. Click **Deploy** and wait for it to finish. Your app's address is now `https://YOUR-APP.vercel.app`.
5. Open Settings, then **Environment Variables**. Set both variables to **Production** only.
6. Open Settings, then **Functions**. Set **Function Region** to the region from step 2 and click **Save**.
7. Open **Deployments**, open the newest one's menu and select **Redeploy**. A region or variable change applies only to a new deployment.

The keys go in before the first build, because the build writes them into the app.

### 4. Tell Supabase the address

1. In Supabase, open Authentication, then **URL Configuration**.
2. Set **Site URL** to `https://YOUR-APP.vercel.app`.
3. Under **Redirect URLs**, keep only that address. Remove any `localhost` entry and any entry with `*`.
4. Click **Save**.

### 5. Check that a branch doesn't deploy

The name has a slash on purpose, because that's what the setting has to cover.

```sh
git switch main
```

```sh
git pull
```

```sh
git switch -c chore/no-deploy-check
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

Now run Part 2 of the [hosted checklist](hosted-checklist.md#part-2-supabase-and-vercel-at-go-live), then the smoke test in #72.

### 6. Only for an empty Supabase project

Skip this if your accounts and categories are already there. You need it only for a new project with no data and no backup to restore.

1. Run the migrations, as in step 7.
2. In Supabase, create your user under Authentication, then **Users**. Signups stay closed.
3. Open the [setup template](../supabase/setup-template.sql) and copy the whole file. There's nothing to fill in.
4. In the **SQL Editor**, start a new query, paste, and click **Run**. Pass: no error, and the `categories` table holds sixteen rows. If it stops with an error, nothing was added, and the message says why.
5. Log in to the app. It asks for your countries, then you add your accounts there.

## After go-live

### 7. Run a migration

Merging to `main` ships. So a pull request with a migration waits until you've run that migration on hosted. Each migration must also work with the code that's already live.

From the pull request's branch, in your own terminal:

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

Open the live app and check that it still works. Then merge the pull request.

### 8. Restore a paused project

Follow [Paused project](hosted-checklist.md#paused-project) in the hosted checklist.

### 9. Roll back a bad deploy

Follow [Roll back a bad deploy](hosted-checklist.md#roll-back-a-bad-deploy) in the hosted checklist.
