"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { authClient, signOut, signUp } from "@/lib/auth/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Lock,
  LogOut,
  Mail,
  User,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";

interface SessionUser {
  id: string;
  email: string;
  name?: string | null;
}

export default function SignUpPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<SessionUser | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);

  const loadSession = async () => {
    try {
      const res = await authClient.getSession();
      if (res?.data?.user) {
        setCurrentUser(res.data.user as SessionUser);
      } else {
        setCurrentUser(null);
      }
    } catch {
      setCurrentUser(null);
    } finally {
      setCheckingSession(false);
    }
  };

  useEffect(() => {
    loadSession();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !password) {
      setError("Please fill in your name, email, and password.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await signUp.email({
        email: email.trim(),
        password,
        name: name.trim(),
      });

      if (res.error) {
        setError(res.error.message || "Failed to create account.");
      } else {
        toast.success("Account created successfully!");
        await loadSession();
      }
    } catch (err: any) {
      setError(err?.message || "An unexpected error occurred during sign-up.");
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    setLoading(true);
    try {
      await signOut();
      setCurrentUser(null);
      toast.success("Signed out.");
    } catch (err: any) {
      toast.error(err?.message || "Failed to sign out.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12 bg-neutral-50">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <Link href="/" className="inline-flex items-center gap-2 mb-2">
            <div className="w-9 h-9 rounded-lg bg-primary flex items-center justify-center text-white font-bold text-lg shadow">
              M
            </div>
            <span className="font-extrabold text-2xl text-neutral-900 tracking-tight">
              Mix<span className="text-accent">imize</span>
            </span>
          </Link>
          <h1 className="text-xl font-bold text-neutral-900 flex items-center justify-center gap-2">
            <UserPlus className="w-5 h-5 text-accent" />
            Create Your Account
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Sign up with email and password using Neon Auth.
          </p>
        </div>

        <Card className="shadow-md border-neutral-200">
          <CardHeader className="space-y-1 pb-4">
            <CardTitle className="text-base">
              {currentUser ? "Signed In" : "Email Sign Up"}
            </CardTitle>
            <CardDescription className="text-xs">
              {currentUser
                ? "Your Neon Auth session is active."
                : "Enter your details below to register a new account."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {checkingSession ? (
              <p className="text-xs text-muted-foreground py-4 text-center">
                Checking session...
              </p>
            ) : currentUser ? (
              <div className="space-y-4">
                <div className="p-3.5 rounded-lg bg-white border border-neutral-900 text-neutral-900 text-xs space-y-1.5">
                  <div className="flex items-center gap-2 font-semibold">
                    <CheckCircle2 className="w-4 h-4 text-neutral-900 shrink-0" />
                    <span>Authenticated as {currentUser.name || currentUser.email}</span>
                  </div>
                  <p className="text-neutral-900">Email: {currentUser.email}</p>
                  <p className="text-neutral-900 font-mono text-[11px]">
                    ID: {currentUser.id}
                  </p>
                </div>

                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleSignOut}
                    disabled={loading}
                    className="w-full text-sm"
                  >
                    <LogOut className="w-4 h-4 mr-1.5" />
                    {loading ? "Signing out..." : "Sign Out"}
                  </Button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {error && (
                  <div className="p-3 rounded-lg bg-white border border-destructive text-destructive text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="name" className="text-xs font-semibold">
                    Full Name
                  </Label>
                  <div className="relative">
                    <User className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <Input
                      id="name"
                      type="text"
                      placeholder="Jane Doe"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="pl-9 text-sm"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="email" className="text-xs font-semibold">
                    Email Address
                  </Label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <Input
                      id="email"
                      type="email"
                      placeholder="you@company.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="pl-9 text-sm"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="password" className="text-xs font-semibold">
                    Password
                  </Label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <Input
                      id="password"
                      type="password"
                      placeholder="At least 8 characters"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="pl-9 text-sm"
                      minLength={8}
                      required
                    />
                  </div>
                </div>

                <Button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-primary hover:bg-primary/90 text-sm"
                >
                  {loading ? "Creating account..." : "Create Account"}
                  <ArrowRight className="w-4 h-4 ml-1.5" />
                </Button>

                <p className="text-center text-xs text-muted-foreground pt-1">
                  Administrator?{" "}
                  <Link
                    href="/admin/login"
                    className="text-primary font-semibold hover:underline"
                  >
                    Sign in here
                  </Link>
                </p>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
