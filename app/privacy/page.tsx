// Meta App (Live mode + App Review) er jonno Privacy Policy page: APP_URL/privacy
// Nijer company info diye lekha check kore nin.
export const metadata = { title: "Privacy Policy - Haeli-X Marketing Agent" };

const wrap = { maxWidth: 760, margin: "0 auto", padding: "40px 20px", lineHeight: 1.7 } as const;

export default function Privacy() {
  return (
    <main style={wrap}>
      <h1>Privacy Policy</h1>
      <p className="muted">Haeli-X Marketing Agent · Haeli-X AI Automation &amp; Business Solution, Bangladesh</p>

      <h2>What this app does</h2>
      <p>Haeli-X Marketing Agent helps businesses plan, create, schedule and publish content to their own Facebook Pages,
        Instagram business accounts and LinkedIn pages, reply to comments and messages, collect leads and manage ads.</p>

      <h2>Data we collect</h2>
      <ul>
        <li>Account details you give us: name, email, company information.</li>
        <li>When you connect Facebook/Instagram: Page and Instagram account IDs, names and access tokens that you authorize.</li>
        <li>Content you create in the app: posts, captions, images and videos.</li>
        <li>Page data needed for the features you use: comments, messages sent to your Page, lead form submissions and post/ad performance.</li>
      </ul>

      <h2>How we use it</h2>
      <p>Only to provide the features you request for your own Pages: publishing and scheduling posts, replying to comments and messages,
        organising leads and showing reports. We do not sell your data or use it for advertising to other parties.</p>

      <h2>AI processing</h2>
      <p>Text and images may be sent to AI providers (via OpenRouter) to generate captions, designs and replies. Only the content needed for that task is sent.</p>

      <h2>Storage and security</h2>
      <p>Data is stored in our database on secured servers. Access tokens are used only to act on the Pages you connected.</p>

      <h2>Your choices and deletion</h2>
      <p>You can disconnect any account from the app at any time, or remove the app from Facebook Settings → Apps and Websites.
        To delete all your data, remove your accounts in the app or contact us; see <a href="/data-deletion">Data Deletion</a>.</p>

      <h2>Contact</h2>
      <p>Haeli-X AI Automation &amp; Business Solution, Dhaka, Bangladesh.</p>
    </main>
  );
}
