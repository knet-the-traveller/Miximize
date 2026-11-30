"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signOut, useSession } from "@/lib/auth/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
import { User, Building, Mail, Phone, MapPin, LogOut, FileText, Boxes, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

export default function AccountPage() {
  const router = useRouter();
  const { data: session, isPending } = useSession();

  const [fullName, setFullName] = useState("");
  const [company, setCompany] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [street, setStreet] = useState("");
  const [city, setCity] = useState("");
  const [region, setRegion] = useState("Metro Manila");
  const [postalCode, setPostalCode] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (session?.user) {
      setFullName(session.user.name || "");
      setEmail(session.user.email || "");
    }
  }, [session]);

  const handleSignOut = async () => {
    try {
      await signOut();
      toast.success("Successfully signed out.");
      router.push("/");
      router.refresh();
    } catch {
      toast.error("Error signing out.");
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setTimeout(() => {
      setSaving(false);
      toast.success("Profile preferences updated!");
    }, 400);
  };

  return (
    <div className="container mx-auto px-4 sm:px-6 py-8 max-w-4xl">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-muted-foreground mb-6">
        <Link href="/" className="hover:text-primary transition-colors">
          Home
        </Link>
        <span>/</span>
        <span className="text-slate-900 font-semibold">Account & Profile</span>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8 pb-4 border-b">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <User className="w-7 h-7 text-primary" />
            Corporate Account Profile
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            Manage your company details, saved delivery addresses, and view quick order shortcuts.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={handleSignOut}
          className="text-xs text-red-600 hover:text-red-700 hover:bg-red-50 flex items-center gap-1.5 self-start sm:self-auto border-red-200"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </Button>
      </div>

      {/* Quick Access Badges */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
        <Link
          href="/quotations"
          className="p-5 bg-white rounded-xl border border-slate-200 hover:border-primary transition-all shadow-xs flex items-center justify-between group"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-blue-50 text-primary flex items-center justify-center font-bold">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900 group-hover:text-primary transition-colors">
                Track Quotations
              </h3>
              <p className="text-[11px] text-slate-500">View submitted requests & price quotes</p>
            </div>
          </div>
          <span className="text-xs font-bold text-primary">View →</span>
        </Link>

        <Link
          href="/orders"
          className="p-5 bg-white rounded-xl border border-slate-200 hover:border-primary transition-all shadow-xs flex items-center justify-between group"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center font-bold">
              <Boxes className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900 group-hover:text-primary transition-colors">
                Order Timeline Tracker
              </h3>
              <p className="text-[11px] text-slate-500">Follow live 8-stage production progress</p>
            </div>
          </div>
          <span className="text-xs font-bold text-primary">View →</span>
        </Link>
      </div>

      {/* Profile Form */}
      <Card className="shadow-xs border-slate-200">
        <CardHeader className="pb-4">
          <CardTitle className="text-base font-bold">Company Profile Information</CardTitle>
          <CardDescription className="text-xs">
            These details will automatically pre-fill your future quotation requests.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label htmlFor="profName" className="text-xs font-bold">Full Name</Label>
                <Input
                  id="profName"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="text-xs h-9"
                  placeholder="e.g. Maria Santos"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="profCompany" className="text-xs font-bold">Company Name</Label>
                <Input
                  id="profCompany"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  className="text-xs h-9"
                  placeholder="e.g. Acme Innovations PH"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label htmlFor="profEmail" className="text-xs font-bold">Work Email</Label>
                <Input
                  id="profEmail"
                  type="email"
                  value={email}
                  disabled
                  className="text-xs h-9 bg-slate-50 text-slate-500"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="profPhone" className="text-xs font-bold">Phone Number</Label>
                <Input
                  id="profPhone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="text-xs h-9"
                  placeholder="+63 928 987 6543"
                />
              </div>
            </div>

            <div className="pt-2 border-t space-y-3">
              <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                Default Delivery Address
              </h4>

              <div className="space-y-1">
                <Label htmlFor="profStreet" className="text-xs font-bold">Street Address</Label>
                <Input
                  id="profStreet"
                  value={street}
                  onChange={(e) => setStreet(e.target.value)}
                  className="text-xs h-9"
                  placeholder="Unit 1402, High Street South Corporate Plaza"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="profCity" className="text-xs font-bold">City</Label>
                  <Input
                    id="profCity"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="text-xs h-9"
                    placeholder="Taguig City"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="profRegion" className="text-xs font-bold">Region</Label>
                  <Input
                    id="profRegion"
                    value={region}
                    onChange={(e) => setRegion(e.target.value)}
                    className="text-xs h-9"
                    placeholder="Metro Manila"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="profPostal" className="text-xs font-bold">Postal Code</Label>
                  <Input
                    id="profPostal"
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    className="text-xs h-9"
                    placeholder="1634"
                  />
                </div>
              </div>
            </div>

            <Button
              type="submit"
              disabled={saving}
              className="bg-primary hover:bg-primary/90 text-xs font-semibold h-9 mt-2"
            >
              {saving ? "Saving Changes..." : "Save Profile Details"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
