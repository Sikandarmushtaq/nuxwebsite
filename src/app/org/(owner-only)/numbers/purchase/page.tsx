'use client';

import React, { useState, useCallback } from 'react';
import Link from 'next/link';
import { useMutation } from '@tanstack/react-query';
import { FiSearch, FiX, FiArrowLeft } from 'react-icons/fi';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Button,
  Input,
  StyledSelect,
} from '@/components/ui';
import { orgApiService } from '@/lib/api/services/org.service';
import type { AvailableNumber } from '@/lib/api/services/onboarding.service';
import { formatCents } from '@/lib/utils/formatting';

const COUNTRIES = [
  { code: 'US', name: 'United States' },
  { code: 'CA', name: 'Canada' },
  { code: 'GB', name: 'United Kingdom' },
];

const NUMBER_TYPES = [
  { value: 'local', label: 'Local' },
  { value: 'toll_free', label: 'Toll-Free' },
];

export default function PurchaseNumbersPage() {
  // Search form state
  const [country, setCountry] = useState('US');
  const [numberType, setNumberType] = useState('local');
  const [areaCode, setAreaCode] = useState('');
  const [results, setResults] = useState<AvailableNumber[]>([]);

  // Selection state
  const [selectedNumbers, setSelectedNumbers] = useState<AvailableNumber[]>([]);

  // Purchase success
  const [purchaseError, setPurchaseError] = useState<string | null>(null);

  const searchMutation = useMutation({
    mutationFn: () =>
      orgApiService.searchNumbers({
        country_code: country,
        area_code: areaCode || undefined,
        number_type: numberType,
        limit: 20,
      }),
    onSuccess: (res) => setResults(res.data),
    onError: () => setResults([]),
  });

  const purchaseMutation = useMutation({
    mutationFn: () =>
      orgApiService.purchaseNumbers(
        selectedNumbers.map((n) => ({
          phoneNumber: n.phoneNumber,
          countryCode: n.countryCode,
          numberType: n.numberType,
          monthlyCostCents: n.monthlyCostCents,
          upfrontCostCents: n.upfrontCostCents,
        }))
      ),
    onSuccess: (res) => {
      if (res.data?.checkoutUrl) {
        window.location.href = res.data.checkoutUrl;
      }
    },
    onError: (err: Error) => {
      setPurchaseError(err.message || 'Purchase failed. Please try again.');
    },
  });

  const toggleNumber = useCallback((num: AvailableNumber) => {
    setSelectedNumbers((prev) => {
      const exists = prev.some((n) => n.phoneNumber === num.phoneNumber);
      if (exists) return prev.filter((n) => n.phoneNumber !== num.phoneNumber);
      return [...prev, num];
    });
    setPurchaseError(null);
  }, []);

  const removeNumber = useCallback((phoneNumber: string) => {
    setSelectedNumbers((prev) => prev.filter((n) => n.phoneNumber !== phoneNumber));
    setPurchaseError(null);
  }, []);

  const handleSearch = () => {
    searchMutation.mutate();
  };

  const handlePurchase = () => {
    if (selectedNumbers.length === 0) return;
    setPurchaseError(null);
    purchaseMutation.mutate();
  };

  const setupTotal = selectedNumbers.reduce((sum, n) => sum + n.upfrontCostCents, 0);
  const monthlyTotal = selectedNumbers.reduce((sum, n) => sum + n.monthlyCostCents, 0);

  const selectClass =
    'w-full rounded-lg border border-[var(--border)] bg-[var(--input)] px-3 py-2 text-sm text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)] focus:border-transparent transition-colors';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Link
          href="/org/numbers"
          className="inline-flex items-center gap-2 text-sm font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors"
        >
          <FiArrowLeft className="w-4 h-4" />
          Back to Numbers
        </Link>
      </div>
      <div>
        <h1 className="text-2xl font-bold text-[var(--foreground)]">Purchase Numbers</h1>
        <p className="text-[var(--muted-foreground)] mt-1">
          Search for available phone numbers and add them to your organization
        </p>
      </div>

      {/* Main layout: 2/3 search + results, 1/3 sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left column: Search + Results */}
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
                    htmlFor="purchase-country-select"
                    className="block text-sm font-medium text-[var(--foreground)] mb-1.5"
                  >
                    Country
                  </label>
                  <StyledSelect
                    id="purchase-country-select"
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
                    htmlFor="purchase-type-select"
                    className="block text-sm font-medium text-[var(--foreground)] mb-1.5"
                  >
                    Type
                  </label>
                  <StyledSelect
                    id="purchase-type-select"
                    value={numberType}
                    onChange={(v) => setNumberType(v)}
                    className={selectClass}
                  >
                    {NUMBER_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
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

          {/* Search error */}
          {searchMutation.isError && (
            <div className="rounded-lg border border-[var(--danger)]/30 bg-[var(--danger)]/5 px-4 py-3">
              <p className="text-sm text-[var(--danger)]">
                Failed to search numbers. Please try again.
              </p>
            </div>
          )}

          {/* Results */}
          {results.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>
                  Available Numbers{' '}
                  <span className="text-sm font-normal text-[var(--muted-foreground)]">
                    ({results.length})
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {results.map((num) => {
                    const isSelected = selectedNumbers.some(
                      (n) => n.phoneNumber === num.phoneNumber
                    );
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
                            {formatCents(num.upfrontCostCents)}
                          </span>
                          <span className="text-xs text-[var(--muted-foreground)] ml-1">setup</span>
                          <span className="text-xs text-[var(--muted-foreground)] ml-2">
                            + {formatCents(num.monthlyCostCents)}/mo
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Empty state after search */}
          {searchMutation.isSuccess && results.length === 0 && (
            <Card>
              <CardContent className="p-6">
                <div className="text-center py-8">
                  <p className="text-[var(--muted-foreground)]">
                    No numbers found matching your criteria. Try a different area code or number
                    type.
                  </p>
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Right column: Selected numbers sidebar */}
        <div className="lg:col-span-1">
          <Card className="sticky top-24">
            <CardHeader>
              <CardTitle>
                Selected Numbers{' '}
                {selectedNumbers.length > 0 && (
                  <span className="text-sm font-normal text-[var(--muted-foreground)]">
                    ({selectedNumbers.length})
                  </span>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {selectedNumbers.length === 0 ? (
                <p className="text-sm text-[var(--muted-foreground)] py-4">
                  No numbers selected yet. Search and click numbers to add them.
                </p>
              ) : (
                <div className="space-y-3 mb-6">
                  {selectedNumbers.map((num) => (
                    <div key={num.phoneNumber} className="flex items-center justify-between py-1">
                      <div className="min-w-0 flex-1">
                        <span className="font-mono text-sm text-[var(--foreground)] block truncate">
                          {num.phoneNumber}
                        </span>
                        <span className="text-xs text-[var(--muted-foreground)]">
                          {num.region || num.locality}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 ml-2 shrink-0">
                        <span className="text-xs text-[var(--muted-foreground)]">
                          {formatCents(num.upfrontCostCents)}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeNumber(num.phoneNumber)}
                          className="text-[var(--danger)] hover:text-[var(--danger)]/80 transition-colors p-0.5"
                          aria-label={`Remove ${num.phoneNumber}`}
                        >
                          <FiX className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Totals */}
              <div className="border-t border-[var(--border)] pt-4 space-y-2 mb-6">
                <div className="flex justify-between text-sm">
                  <span className="text-[var(--muted-foreground)]">Setup total</span>
                  <span className="font-semibold text-[var(--foreground)]">
                    {formatCents(setupTotal)}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-[var(--muted-foreground)]">Monthly total</span>
                  <span className="font-semibold text-[var(--foreground)]">
                    {formatCents(monthlyTotal)}/mo
                  </span>
                </div>
              </div>

              {/* Purchase error */}
              {purchaseError && (
                <div className="rounded-lg border border-[var(--danger)]/30 bg-[var(--danger)]/5 px-3 py-2 mb-4">
                  <p className="text-xs text-[var(--danger)]">{purchaseError}</p>
                </div>
              )}

              {/* Purchase button */}
              <Button
                onClick={handlePurchase}
                disabled={selectedNumbers.length === 0}
                loading={purchaseMutation.isPending}
                className="w-full"
              >
                {purchaseMutation.isPending
                  ? 'Processing...'
                  : selectedNumbers.length === 0
                    ? 'Select Numbers to Purchase'
                    : `Purchase ${selectedNumbers.length} Number${selectedNumbers.length > 1 ? 's' : ''}`}
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
