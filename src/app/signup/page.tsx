'use client';

import React from 'react';
import Link from 'next/link';
import { FiPhone, FiZap, FiUsers } from 'react-icons/fi';
import { Card, CardContent } from '@/components/ui';
import { Button } from '@/components/ui';

const features = [
  { icon: <FiPhone className="w-6 h-6 text-[var(--primary-600)]" />, title: 'Choose Numbers', desc: 'Select local or toll-free numbers from 40+ countries' },
  { icon: <FiZap className="w-6 h-6 text-[var(--primary-600)]" />, title: 'Quick Setup', desc: 'Automated provisioning gets you calling in minutes' },
  { icon: <FiUsers className="w-6 h-6 text-[var(--primary-600)]" />, title: 'Team Ready', desc: 'Add team members and manage from one dashboard' },
];

export default function SignupPage() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[70vh]">
      <div className="max-w-2xl text-center">
        <h1 className="text-4xl sm:text-5xl font-bold text-[var(--foreground)] mb-6">
          Professional VoIP for{' '}
          <span className="text-[var(--primary-600)]">Your Business</span>
        </h1>
        <p className="text-lg text-[var(--muted-foreground)] mb-8 leading-relaxed">
          Get your business phone system up and running in minutes. Choose your numbers,
          set up your team, and start making calls from anywhere.
        </p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center mb-12">
          <Link href="/signup/start">
            <Button size="xl">Get Started</Button>
          </Link>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mt-12">
          {features.map((item) => (
            <Card key={item.title}>
              <CardContent className="p-6 text-center">
                <div className="w-12 h-12 rounded-lg bg-[var(--primary-600)]/10 flex items-center justify-center mx-auto mb-4">
                  {item.icon}
                </div>
                <h3 className="font-semibold text-[var(--foreground)] mb-2">{item.title}</h3>
                <p className="text-sm text-[var(--muted-foreground)]">{item.desc}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
