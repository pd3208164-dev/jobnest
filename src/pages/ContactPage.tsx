import React, { useState } from 'react';
import { CheckCircle2, Mail, MapPin, Clock } from 'lucide-react';
import { supabase, isSchemaMissingError } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../components/Toast';
import { SchemaSetupBanner } from '../components/SchemaSetupBanner';

export function ContactPage() {
  const { schemaMissing, setSchemaMissing } = useAuth();
  const { showToast } = useToast();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !subject.trim() || !message.trim()) {
      showToast('Please complete all required fields.', 'error');
      return;
    }
    const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
    if (!emailValid) {
      showToast('Please provide a valid email address.', 'error');
      return;
    }
    setSubmitting(true);
    const { error } = await supabase.from('contact_messages').insert({
      name: name.trim(),
      email: email.trim(),
      subject: subject.trim(),
      message: message.trim(),
    });
    setSubmitting(false);

    if (error) {
      if (isSchemaMissingError(error)) setSchemaMissing(true);
      showToast(error.message, 'error');
      return;
    }
    setSubmitted(true);
    setName('');
    setEmail('');
    setSubject('');
    setMessage('');
    showToast('Your message has been sent.', 'success');
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
      <div className="max-w-2xl">
        <p className="text-sm font-medium text-[#0D9488]">Contact</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-[#0F1E36]">
          How can we help?
        </h1>
        <p className="mt-2 text-sm sm:text-base text-[#475569]">
          Questions about posting a role, verifying your company, or managing
          your account? Send our team a note directly.
        </p>
      </div>

      {schemaMissing && <SchemaSetupBanner />}

      <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-7">
          {submitted ? (
            <div className="bg-white border border-[#0D9488]/40 rounded-lg p-8 text-center">
              <CheckCircle2 className="w-10 h-10 text-[#0D9488] mx-auto" />
              <h2 className="mt-4 text-xl font-semibold text-[#0F1E36]">
                Message received
              </h2>
              <p className="mt-2 text-sm text-[#475569] max-w-md mx-auto">
                Thank you for reaching out. Your inquiry has been saved for our
                support team and we will follow up by email.
              </p>
              <button
                type="button"
                onClick={() => setSubmitted(false)}
                className="mt-6 px-5 py-2 text-sm font-medium text-[#1D4ED8] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-lg cursor-pointer"
              >
                Send another message
              </button>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              className="bg-white border border-[#E2E8F0] rounded-lg p-6 sm:p-8 space-y-5"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-[#0F172A] mb-1">
                    Full name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Alex Morgan"
                    className="w-full px-3 py-2.5 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#0F172A] mb-1">
                    Email address
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="alex@company.com"
                    className="w-full px-3 py-2.5 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-[#0F172A] mb-1">
                  Subject
                </label>
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Recruiter verification inquiry"
                  className="w-full px-3 py-2.5 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-[#0F172A] mb-1">
                  Message
                </label>
                <textarea
                  required
                  rows={5}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Tell us how we can assist you…"
                  className="w-full px-3 py-2.5 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#1D4ED8] resize-y"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                {submitting ? 'Sending…' : 'Send message'}
              </button>
            </form>
          )}
        </div>

        <aside className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-5">
            <h2 className="text-base font-semibold text-[#0F1E36]">
              Support channels
            </h2>
            <div className="flex items-start gap-3">
              <Mail className="w-5 h-5 text-[#1D4ED8] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-[#0F172A]">Email</p>
                <p className="text-sm text-[#475569]">support@jobnest.portal</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Clock className="w-5 h-5 text-[#0D9488] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-[#0F172A]">Response window</p>
                <p className="text-sm text-[#475569]">Monday – Friday, within 1 business day</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <MapPin className="w-5 h-5 text-[#475569] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-[#0F172A]">Operations</p>
                <p className="text-sm text-[#475569]">Distributed global team</p>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
