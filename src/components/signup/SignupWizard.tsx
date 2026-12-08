'use client';

import React, { useMemo, useState } from 'react';
import StepIndicator from './StepIndicator';
import BusinessEditStep from './BusinessEditStep';
// Number selection + Stripe/auto-pay checkout DISABLED — signup is now a simple
// lead-capture form (see LeadSignupForm); admin provisions after review. Kept
// (commented) so the old flow is easy to restore.
// import NumberSelectionStep from './NumberSelectionStep';
import SmsCampaignStep from './SmsCampaignStep';
// import CheckoutStep from './CheckoutStep';
import type { SignupOrderData } from '@/lib/api/services/onboarding.service';

interface SignupWizardProps {
  token: string;
  order: SignupOrderData;
}

export default function SignupWizard({ token, order }: SignupWizardProps) {
  const serverStep = useMemo(() => {
    switch (order.status) {
      case 'draft':
        return 2;
      case 'numbers_selected':
        return 3;
      case 'checkout_pending':
        return 4;
      default:
        return 4;
    }
  }, [order.status]);

  const [overrideStep, setOverrideStep] = useState<number | null>(null);
  const currentStep = overrideStep ?? serverStep;

  const steps = ['Business Details', 'Select Numbers', 'SMS Campaign', 'Checkout'];

  const handleStepClick = (step: number) => {
    if (step < currentStep) {
      setOverrideStep(step);
    }
  };

  const handleBack = () => {
    if (currentStep > 1) {
      setOverrideStep(currentStep - 1);
    }
  };

  const handleForward = () => {
    setOverrideStep(null);
  };

  return (
    <div className="max-w-4xl mx-auto">
      <StepIndicator steps={steps} currentStep={currentStep} onStepClick={handleStepClick} />

      <div className="mt-8">
        {currentStep === 1 && (
          <BusinessEditStep token={token} order={order} onContinue={handleForward} />
        )}
        {/* Number selection DISABLED (lead-capture signup — see LeadSignupForm).
        {currentStep === 2 && (
          <NumberSelectionStep token={token} order={order} onBack={handleBack} onContinue={handleForward} />
        )} */}
        {currentStep === 3 && (
          <SmsCampaignStep
            token={token}
            order={order}
            onBack={handleBack}
            onContinue={handleForward}
          />
        )}
        {/* Payment / auto-pay checkout DISABLED — admin provisions after review.
        {currentStep === 4 && (
          <CheckoutStep token={token} order={order} onBack={handleBack} />
        )} */}
      </div>
    </div>
  );
}
