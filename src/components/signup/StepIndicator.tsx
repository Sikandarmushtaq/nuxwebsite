'use client';

import React from 'react';
import { FiCheck } from 'react-icons/fi';

interface StepIndicatorProps {
  steps: string[];
  currentStep: number;
  onStepClick?: (step: number) => void;
}

export default function StepIndicator({ steps, currentStep, onStepClick }: StepIndicatorProps) {
  return (
    <nav aria-label="Signup progress">
      <ol className="flex items-center justify-center space-x-4 sm:space-x-8">
        {steps.map((step, index) => {
          const stepNum = index + 1;
          const isActive = stepNum === currentStep;
          const isCompleted = stepNum < currentStep;
          const isClickable = isCompleted && !!onStepClick;

          return (
            <li key={step} className="flex items-center">
              <button
                type="button"
                disabled={!isClickable}
                onClick={() => isClickable && onStepClick(stepNum)}
                className={`flex items-center ${
                  isClickable ? 'cursor-pointer group' : 'cursor-default'
                }`}
              >
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold transition-colors ${
                    isCompleted
                      ? `bg-[var(--primary-600)] text-white ${isClickable ? 'group-hover:ring-4 group-hover:ring-[var(--primary-600)]/20' : ''}`
                      : isActive
                      ? 'bg-[var(--primary-600)] text-white ring-4 ring-[var(--primary-600)]/20'
                      : 'bg-[var(--muted)] text-[var(--muted-foreground)]'
                  }`}
                  aria-current={isActive ? 'step' : undefined}
                >
                  {isCompleted ? <FiCheck className="w-4 h-4" /> : stepNum}
                </div>
                <span
                  className={`ml-2 text-sm font-medium hidden sm:block transition-colors ${
                    isActive
                      ? 'text-[var(--primary-600)]'
                      : isCompleted
                      ? `text-[var(--foreground)] ${isClickable ? 'group-hover:text-[var(--primary-600)]' : ''}`
                      : 'text-[var(--muted-foreground)]'
                  }`}
                >
                  {step}
                </span>
              </button>
              {index < steps.length - 1 && (
                <div
                  className={`ml-4 sm:ml-8 h-0.5 w-8 sm:w-16 transition-colors ${
                    isCompleted ? 'bg-[var(--primary-600)]' : 'bg-[var(--muted)]'
                  }`}
                  aria-hidden="true"
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
