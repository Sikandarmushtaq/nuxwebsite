'use client';

import React, { useState, useEffect } from 'react';
import { FiSearch, FiX, FiArrowLeft } from 'react-icons/fi';
import { useSearchNumbers, useSetNumbers } from '@/lib/hooks/useSignup';
import { useSignupStore } from '@/lib/stores/signup';
import { Card, CardContent, Button, Input, StyledSelect } from '@/components/ui';
import type { SignupOrderData, AvailableNumber } from '@/lib/api/services/onboarding.service';

interface Props {
  token: string;
  order: SignupOrderData;
  onBack?: () => void;
  onContinue?: () => void;
}

const COUNTRIES = [
  { code: 'US', name: 'United States' },
  { code: 'CA', name: 'Canada' },
  { code: 'GB', name: 'United Kingdom' },
];

export default function NumberSelectionStep({ token, order, onBack, onContinue }: Props) {
  const [country, setCountry] = useState('US');
  const [areaCode, setAreaCode] = useState('');
  const [numberType, setNumberType] = useState('local');
  const [results, setResults] = useState<AvailableNumber[]>([]);

  const { selectedNumbers, toggleNumber, setSelectedNumbers } = useSignupStore();
  const searchMutation = useSearchNumbers();

  // Sync store with order's saved numbers on mount
  useEffect(() => {
    if (order.numbers.length > 0) {
      setSelectedNumbers(
        order.numbers.map((n) => ({
          phoneNumber: n.phoneNumber,
          countryCode: n.countryCode,
          region: n.region ?? undefined,
          locality: n.locality ?? undefined,
          numberType: n.numberType,
          monthlyCostCents: n.monthlyCostCents,
          upfrontCostCents: n.upfrontCostCents,
        }))
      );
    } else {
      setSelectedNumbers([]);
    }
  }, [order.numbers, setSelectedNumbers]);
  const setNumbersMutation = useSetNumbers(token);

  const handleSearch = async () => {
    try {
      const res = await searchMutation.mutateAsync({
        country_code: country,
        area_code: areaCode || undefined,
        number_type: numberType,
        limit: 20,
      });
      setResults(res.data);
    } catch {
      // Error handled by mutation
    }
  };

  const handleContinue = async () => {
    if (selectedNumbers.length === 0) return;
    await setNumbersMutation.mutateAsync(selectedNumbers);
    onContinue?.();
  };

  const total = selectedNumbers.reduce((sum, n) => sum + n.upfrontCostCents, 0);

  const selectClass =
    'w-full rounded-lg border border-[var(--border)] bg-[var(--input)] px-3 py-2 text-sm text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)] focus:border-transparent transition-colors';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
      <div className="lg:col-span-2 space-y-6">
        {/* Search Form */}
        <Card>
          <CardContent className="p-6">
            <h2 className="text-xl font-bold text-[var(--foreground)] mb-4">
              Search Phone Numbers
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <label
                  htmlFor="country-select"
                  className="block text-sm font-medium text-[var(--foreground)] mb-1.5"
                >
                  Country
                </label>
                <StyledSelect
                  id="country-select"
                  value={country}
                  onChange={(v) => setCountry(v)}
                  className={selectClass}
                >
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </StyledSelect>
              </div>
              <div>
                <label
                  htmlFor="type-select"
                  className="block text-sm font-medium text-[var(--foreground)] mb-1.5"
                >
                  Type
                </label>
                <StyledSelect
                  id="type-select"
                  value={numberType}
                  onChange={(v) => setNumberType(v)}
                  className={selectClass}
                >
                  <option value="local">Local</option>
                  <option value="toll_free">Toll-Free</option>
                </StyledSelect>
              </div>
              <Input
                label="Area Code"
                value={areaCode}
                onChange={(e) => setAreaCode(e.target.value)}
                placeholder="e.g. 212"
              />
              <div className="flex items-end">
                <Button
                  onClick={handleSearch}
                  loading={searchMutation.isPending}
                  className="w-full"
                >
                  <FiSearch className="w-4 h-4" />
                  {searchMutation.isPending ? 'Searching...' : 'Search'}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Results */}
        {results.length > 0 && (
          <Card>
            <CardContent className="p-6">
              <h3 className="text-lg font-semibold text-[var(--foreground)] mb-4">
                Available Numbers ({results.length})
              </h3>
              <div className="space-y-2">
                {results.map((num) => {
                  const isSelected = selectedNumbers.some((n) => n.phoneNumber === num.phoneNumber);
                  return (
                    <button
                      key={num.phoneNumber}
                      type="button"
                      onClick={() => toggleNumber(num)}
                      className={`w-full flex items-center justify-between p-4 rounded-xl border-2 transition-all ${
                        isSelected
                          ? 'border-[var(--primary-600)] bg-[var(--primary-600)]/10'
                          : 'border-[var(--border)] hover:border-[var(--muted-foreground)]/40'
                      }`}
                    >
                      <div className="text-left">
                        <span className="font-mono text-lg font-semibold text-[var(--foreground)]">
                          {num.phoneNumber}
                        </span>
                        <span className="ml-3 text-sm text-[var(--muted-foreground)]">
                          {num.region || num.locality}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-sm font-semibold text-[var(--foreground)]">
                          ${(num.upfrontCostCents / 100).toFixed(2)}
                        </span>
                        <span className="text-xs text-[var(--muted-foreground)] ml-1">setup</span>
                        <span className="text-xs text-[var(--muted-foreground)] ml-2">
                          + ${(num.monthlyCostCents / 100).toFixed(2)}/mo
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Sidebar */}
      <div className="lg:col-span-1">
        <Card className="sticky top-24">
          <CardContent className="p-6">
            <h3 className="text-lg font-semibold text-[var(--foreground)] mb-4">
              Selected Numbers
            </h3>
            {selectedNumbers.length === 0 ? (
              <p className="text-sm text-[var(--muted-foreground)]">No numbers selected yet</p>
            ) : (
              <div className="space-y-3 mb-6">
                {selectedNumbers.map((num) => (
                  <div key={num.phoneNumber} className="flex items-center justify-between">
                    <span className="font-mono text-sm text-[var(--foreground)]">
                      {num.phoneNumber}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleNumber(num)}
                      className="text-[var(--danger)] hover:text-[var(--danger)]/80 transition-colors"
                      aria-label={`Remove ${num.phoneNumber}`}
                    >
                      <FiX className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="border-t border-[var(--border)] pt-4 mb-6">
              <div className="flex justify-between text-sm mb-1">
                <span className="text-[var(--muted-foreground)]">Setup total</span>
                <span className="font-semibold text-[var(--foreground)]">
                  ${(total / 100).toFixed(2)}
                </span>
              </div>
            </div>
            <div className="flex gap-3">
              {onBack && (
                <Button type="button" variant="outline" onClick={onBack} className="flex-shrink-0">
                  <FiArrowLeft className="w-4 h-4" />
                </Button>
              )}
              <Button
                onClick={handleContinue}
                disabled={selectedNumbers.length === 0}
                loading={setNumbersMutation.isPending}
                className="w-full"
              >
                {setNumbersMutation.isPending ? 'Saving...' : 'Continue'}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
