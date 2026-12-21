// Meta App Review er jonno Data Deletion instructions page: APP_URL/data-deletion
export const metadata = { title: "Data Deletion - Haeli-X Marketing Agent" };

export default async function DataDeletion({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code } = await searchParams;
  return (
    <main style={{ maxWidth: 760, margin: "0 auto", padding: "40px 20px", lineHeight: 1.7 }}>
      <h1>Data Deletion</h1>
      {code && <p><b>Your deletion request has been received.</b> Confirmation code: <code>{code}</code>. Your data will be deleted within 30 days.</p>}
      <p>To delete the data Haeli-X Marketing Agent holds about your Facebook/Instagram accounts:</p>
      <ol>
        <li>Log in to the app → <b>Social Accounts</b> → click <b>Remove</b> next to each account. Its access token is deleted immediately.</li>
        <li>Or go to Facebook → Settings &amp; privacy → Settings → <b>Apps and Websites</b>, remove <b>Haeli-X Marketing Agent</b> and choose to send a deletion request.</li>
        <li>Or contact Haeli-X AI Automation &amp; Business Solution and ask us to delete your account and all related data.</li>
      </ol>
    </main>
  );
}
