import { Link } from "react-router";

export default function Home() {
  return (
    <>
      <nav><Link to="/login">Log in</Link></nav>
      <main>
        <h1>Online booking for pet groomers</h1>
        <p>Customers pick a time and pay with QR Ph. You see it on your calendar.</p>
        <h2>How it works</h2>
        <ol>
          <li>Share your shop's booking link, for example in your Facebook automatic reply.</li>
          <li>Customers pick a service and a free time, and pay the base price.</li>
          <li>The booking is on your calendar, and you both get an email.</li>
        </ol>
      </main>
    </>
  );
}
