# Keep and restore backups

How the owner keeps backup files, and loads one into a new Supabase project. The owner runs every step. Claude never does, and never handles a real backup file.

This file is public. Never add a real key, address, project ID or email to it. Words in capitals, such as `YOUR-PROJECT-ID`, are placeholders.

Use Safari and your own terminal. Each command sits in its own block, so copy one at a time. If a setting has moved, search the dashboard for its name.

## Keep backups

A backup holds your real bank text, your account names and their last four digits. The only places for one are your downloads, for a moment, and the folder below.

- **Never** put a backup in this repo, in any folder Claude works in, or in an issue or a pull request. That goes for the zip, any file from inside it, and a screenshot of either.
- Don't keep one in iCloud, Dropbox or any other synced folder.

Once, before your first backup:

1. In System Settings, open **Privacy & Security**, then **FileVault**. Pass: it's on. It's what encrypts the files.
2. In Safari, open Settings, then **General**, and find **File download location**. Pass: the folder isn't in iCloud. If you use Downloads, open System Settings, then your name, then **iCloud**, then **Drive**, and check that Downloads isn't synced.
3. On the same Safari page, clear **Open "safe" files after downloading**. Safari then keeps the zip as one file. The zip carries a checksum, so the restore can tell if even one letter of it has changed.
4. Make the folder:

```sh
mkdir -p ~/"Budget Builder Backups"
```

After each backup, drag the zip from your downloads to **Budget Builder Backups** in your home folder. Pass: it's no longer in your downloads.

If Safari unzipped a backup already, move the whole folder it made. You can restore from the `data.json` inside it, but without the checksum.

## Restore a backup

A restore goes into a new, empty Supabase project, never the one you use. There are two kinds, and both start with steps 1 to 10:

- **A test restore** proves your backups work. It uses a spare Free project, which you delete the same day.
- **A real restore** is for when the live project is lost or damaged. The new project becomes the live one.

**If a step shows something other than what it says you should see, stop there.** Don't try the next step. Nothing here changes your live project or your backup file, so you can always delete the new project and start again from step 1.

### 1. Create the new project

1. In the [Supabase dashboard](https://supabase.com/dashboard), click **New project**. Free allows 2 active projects. If it won't let you create another, stop: don't delete or pause a project to make room until you're sure which one is live.
2. Name it `restore-test`, or `budget-builder-2` for a real restore.
3. Choose a database password of letters and numbers only, at least 20 of them, and save it in your password manager.
4. Choose the same region as your live project, then create it.

You should see the new project's page, and after a few minutes its status as healthy.

Look at the address in Safari. It ends in the project's ID, a run of 20 letters. **Write down the ID's last four letters.** You check them in step 8. Keep this tab open, and close any tab that shows your live project.

### 2. Close signups

A new project lets anyone sign up. In the new project, do S3 and S4 of the [hosted checklist](hosted-checklist.md#s3-signups-closed).

You should see both settings off after you reload the page.

### 3. Get the code ready

In your terminal, go to your own checkout of this repo, then run these one at a time:

```sh
git switch main
```

```sh
git pull
```

```sh
npm ci
```

You should see no line that starts with `error` or `npm error`.

### 4. Apply the migrations

These are the same commands as in the [deploy steps](deploy-steps.md#7-run-a-migration), with the new project's ID.

```sh
npx supabase@2.122.0 login
```

Replace `YOUR-PROJECT-ID` with the **new** project's ID, from the address in Safari:

```sh
npx supabase@2.122.0 link --project-ref YOUR-PROJECT-ID
```

This one waits for the new project's database password, and shows nothing while you paste it:

```sh
read -rs "SUPABASE_DB_PASSWORD?Database password: "
```

```sh
export SUPABASE_DB_PASSWORD
```

The dry run changes nothing:

```sh
npx supabase@2.122.0 db push --linked --dry-run
```

You should see a list of **every** migration, as many as this prints:

```sh
ls supabase/migrations
```

**Stop if the dry run says the database is up to date, or lists only some of them.** That isn't a new project, so you may have used your live project's ID.

```sh
npx supabase@2.122.0 db push --linked
```

Type `y` when it asks. You should see it finish with no error.

```sh
unset SUPABASE_DB_PASSWORD
```

### 5. Let the secret key write to the tables

A new Supabase project may not give its secret key any access to the tables. In the new project, open the **SQL Editor**, start a new query, paste this and click **Run**:

```sql
grant select, insert on all tables in schema public to service_role;
```

You should see "Success. No rows returned". It's safe to run twice.

### 6. Create your login

In the new project, open Authentication, then **Users**, and create your user with your email and a password. Leave **Auto confirm user?** on.

You should see exactly one user.

**Don't run the setup template, and don't open the app on this project yet.** The template adds sixteen categories, and the app saves your countries. The backup brings both, and the restore refuses a project that already holds a row.

### 7. Give the restore the address and the key

Click **Connect** in the new project and copy the project's URL, which ends in `.supabase.co`. Run this, paste the URL and press Return:

```sh
read -r "RESTORE_PROJECT_URL?Project URL: "
```

Open Project Settings, then **API Keys**, and copy the **secret** key, which starts with `sb_secret_`. If there's none, create one there. It can read and write everything in the new project, so never paste it anywhere but here. Run this, paste the key and press Return. Nothing shows while you paste:

```sh
read -rs "RESTORE_SECRET_KEY?Secret key: "
```

```sh
export RESTORE_PROJECT_URL RESTORE_SECRET_KEY
```

You should see no output from the last command. Neither value is saved to a file or your terminal's history.

### 8. Run the restore

Copy this with the space at its end, paste it, but don't press Return yet:

```sh
npm run restore -- 
```

Drag the backup from **Budget Builder Backups** in Finder into the terminal window, which types its path. Then press Return.

You should see when the backup was made, how many rows each table has, and four letters from the project's ID, then a question. Nothing has been written yet.

1. Compare the four letters with the ones you wrote down in step 1. **If they differ, press Return to stop.**
2. If they match, type `restore` and press Return.

You should see "Restore finished", with the same count for every table.

If you see anything else, the message says what to do:

- **"Nothing was restored"**, or a message that ends in what to fix: the project is unchanged. Fix that one thing and run this step again.
- **"This project already holds rows"**: check step 1's four letters, in case this is your live project. Nothing in it was changed. If it's the new project, something was added to it early: delete it and start again from step 1.
- **"Don't use it"**, or the window closed or the Mac slept before "Restore finished": part of the backup may be in the new project, and part not. Nothing cleans that up for you. Delete the new project, as in "Finish a test restore" below, and start again from step 1. Your backup file is fine.

### 9. Clear the key

```sh
unset RESTORE_PROJECT_URL RESTORE_SECRET_KEY
```

### 10. Look at the rows

In the new project, open the **Table Editor**, then `transactions`. You should see your rows, and the count from step 8 at the bottom of the page.

## Finish a test restore

**Do this the same day.** Until you do, the spare project holds a full copy of your bank text and account digits.

1. In the dashboard, open the spare project. Check its ID's last four letters against step 1, because the next click can't be undone.
2. Open Project Settings, then **General**, and click **Delete project**. Type the name it asks for: `restore-test`.
3. You should see your live project still listed, and the spare one gone. Its secret key goes with it.

Your checkout is still linked to the deleted project. That's fine: the [deploy steps](deploy-steps.md#7-run-a-migration) link it to the live one again before each migration.

If you report the result, such as in #67, give only the counts and pass or fail. If a step was wrong, say which step, without a screenshot.

## Finish a real restore

1. In the new project, open Project Settings, then **API Keys**, and delete the secret key you used. The app doesn't need one.
2. Point the app at the new project with [step 10 of the deploy steps](deploy-steps.md#10-switch-the-app-to-another-supabase-project).
3. Keep the old project until the app shows the rows you expect from the new one. Anything you changed after the backup was made is only in the old project.
4. Take a new backup from Settings.
