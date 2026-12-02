"use client";

import { Smartphone } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useKongposhStore } from "@/store/useKongposhStore";

export default function LoginPage() {
  const router = useRouter();
  const loginDemoUser = useKongposhStore((s) => s.loginDemoUser);

  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");

  const handleSendOtp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[6-9]\d{9}$/.test(phone)) return;
    setOtpSent(true);
    setOtp("123456");
  };

  const handleVerifyOtp = (e: React.FormEvent) => {
    e.preventDefault();
    if (otp.length !== 6) return;
    loginDemoUser({
      name: name.trim() || "Zoya Qureshi",
      phone: `+91 ${phone}`,
    });
    router.push("/account");
  };

  const handleGoogleDemo = () => {
    loginDemoUser({
      name: "Zoya Qureshi",
      phone: "+91 98112 44019",
      email: "zoya.qureshi@example.in",
    });
    router.push("/account");
  };

  return (
    <div className="max-w-md mx-auto w-full px-4 py-14">
      <div className="border border-outline rounded-xs p-6 bg-surface flex flex-col gap-5">
        <div className="border-b border-outline pb-3">
          <span className="font-label text-[11px] uppercase tracking-widest text-tertiary">
            Patron Sign-In
          </span>
          <h1 className="font-headline text-3xl text-on-surface mt-1">
            Welcome to Kongposh
          </h1>
          <p className="font-body text-xs text-on-surface-variant mt-1">
            Sign in with your Indian mobile number (OTP) or Google account.
          </p>
        </div>

        {!otpSent ? (
          <form onSubmit={handleSendOtp} className="flex flex-col gap-3">
            <div>
              <label className="block font-label text-[11px] uppercase tracking-wider mb-1">
                Your Name (Optional)
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Zoya Qureshi"
                className="w-full bg-surface border border-outline px-3 py-2.5 rounded-xs text-sm"
              />
            </div>

            <div>
              <label className="block font-label text-[11px] uppercase tracking-wider mb-1">
                Mobile Number (+91)
              </label>
              <input
                type="tel"
                required
                maxLength={10}
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
                placeholder="10-digit mobile number"
                className="w-full bg-surface border border-outline px-3 py-2.5 rounded-xs text-sm tabular-nums"
              />
            </div>

            <button
              type="submit"
              disabled={!/^[6-9]\d{9}$/.test(phone)}
              className="mt-1 inline-flex items-center justify-center gap-2 bg-primary text-on-primary py-3 rounded-xs font-label text-xs uppercase tracking-wider disabled:opacity-50 cursor-pointer"
            >
              <Smartphone className="w-4 h-4" />
              Send Login OTP
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="flex flex-col gap-3">
            <p className="font-body text-xs text-on-surface-variant">
              OTP sent to <strong>+91 {phone}</strong> (demo code prefilled:{" "}
              <code>123456</code>).
            </p>
            <input
              type="text"
              maxLength={6}
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
              className="w-full bg-surface border border-outline px-3 py-2.5 rounded-xs text-center tracking-[0.4em] font-label text-sm tabular-nums"
            />
            <button
              type="submit"
              disabled={otp.length !== 6}
              className="bg-primary text-on-primary py-3 rounded-xs font-label text-xs uppercase tracking-wider cursor-pointer"
            >
              Verify &amp; Enter Account
            </button>
          </form>
        )}

        <div className="relative flex py-1 items-center">
          <div className="flex-grow border-t border-outline" />
          <span className="shrink mx-3 font-label text-[11px] uppercase text-on-surface-variant">
            Or
          </span>
          <div className="flex-grow border-t border-outline" />
        </div>

        <button
          type="button"
          onClick={handleGoogleDemo}
          className="w-full border border-outline bg-surface-container/60 py-2.5 rounded-xs font-label text-xs uppercase tracking-wider hover:border-on-surface cursor-pointer"
        >
          Continue with Google (Demo Patron)
        </button>
      </div>
    </div>
  );
}
