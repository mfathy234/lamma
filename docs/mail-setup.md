# Connect Gmail or Outlook to Lamma mail

Lamma can show your mail itself instead of opening the website. Google and Microsoft require an ID for that, which you create once per account. Menu names may differ slightly from the ones below.

In Lamma: **Settings > Apps**, set **Layout** to **Lamma mail**, then open the app and enter the ID there. You sign in in your own browser; Lamma never sees your password. Mail is not saved on this computer, only an encrypted key.

## Gmail

1. Open https://console.cloud.google.com with the Gmail account you want to connect, and create a project.
2. Enable the **Gmail API**.
3. Set up the OAuth consent screen with the **Personal** user type. This choice is permanent, and only this Google account will be able to sign in. A second Gmail account needs its own project.
4. Under **Data access**, add `https://www.googleapis.com/auth/gmail.modify`.
5. Create an **OAuth client ID** of type **Desktop app**, then copy its ID and secret into Lamma.

## Outlook

Check that your company allows this before you connect a work account.

1. Open https://entra.microsoft.com, then **App registrations** > **New registration**. Microsoft may ask you to create a directory first. If your company blocks this, IT has to do it.
2. Name: `Lamma`. For a personal Outlook account, allow personal Microsoft accounts. For work, this organization only is enough.
3. Redirect URI: platform **Mobile and desktop applications**, value `http://localhost`.
4. Under **API permissions**, add these Microsoft Graph **delegated** permissions: `offline_access`, `User.Read`, `Mail.ReadWrite`, `Mail.Send`.
5. Copy the **Application (client) ID** into Lamma. If the app is for one organization only, also copy the **Directory (tenant) ID**. No secret is needed.

"Need admin approval" in the browser means your company's IT must approve it.

## Disconnect

**Settings > Apps > Connected to Lamma mail > Disconnect** deletes the key from this computer. You can also remove Lamma's access in your Google or Microsoft account.
