'use client';

/**
 * Call History Filters
 *
 * Search bar, direction filter, and status filter for the call history page.
 *
 * @module app/phone/history/CallHistoryFilters
 */

import React from 'react';
import { FiSearch, FiFilter, FiX, FiClock } from 'react-icons/fi';
import { CardHeader, CardTitle, Button, Input, StyledSelect } from '@/components/ui';

export type DirectionFilter = 'all' | 'inbound' | 'outbound';
export type StatusFilter = 'all' | 'completed' | 'missed' | 'no-answer' | 'blocked' | 'dnd';

export interface CallHistoryFiltersProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  directionFilter: DirectionFilter;
  onDirectionFilterChange: (value: DirectionFilter) => void;
  statusFilter: StatusFilter;
  onStatusFilterChange: (value: StatusFilter) => void;
  showFilters: boolean;
  onToggleFilters: () => void;
}

export function CallHistoryFilters({
  searchQuery,
  onSearchChange,
  directionFilter,
  onDirectionFilterChange,
  statusFilter,
  onStatusFilterChange,
  showFilters,
  onToggleFilters,
}: CallHistoryFiltersProps) {
  return (
    <CardHeader>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <CardTitle className="flex items-center gap-2">
          <FiClock className="w-5 h-5" />
          Call Records
        </CardTitle>
        <div className="flex items-center gap-2">
          {/* Search */}
          <div className="relative">
            <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted-foreground)]" />
            <Input
              type="text"
              placeholder="Search by number..."
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              className="pl-10 w-64"
            />
          </div>
          {/* Filter Toggle */}
          <Button variant={showFilters ? 'primary' : 'outline'} size="sm" onClick={onToggleFilters}>
            <FiFilter className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Filters */}
      {showFilters && (
        <div className="flex flex-wrap gap-4 mt-4 pt-4 border-t border-[var(--border)]">
          <div>
            <label className="text-xs font-medium text-[var(--muted-foreground)] mb-1 block">
              Direction
            </label>
            <StyledSelect
              value={directionFilter}
              onChange={(v) => onDirectionFilterChange(v as DirectionFilter)}
              className="bg-[var(--background)]"
            >
              <option value="all">All Directions</option>
              <option value="inbound">Inbound</option>
              <option value="outbound">Outbound</option>
            </StyledSelect>
          </div>
          <div>
            <label className="text-xs font-medium text-[var(--muted-foreground)] mb-1 block">
              Status
            </label>
            <StyledSelect
              value={statusFilter}
              onChange={(v) => onStatusFilterChange(v as StatusFilter)}
              className="bg-[var(--background)]"
            >
              <option value="all">All Statuses</option>
              <option value="completed">Completed</option>
              <option value="missed">Missed</option>
              <option value="no-answer">No Answer</option>
              <option value="blocked">Blocked</option>
              <option value="dnd">Missed (DND)</option>
            </StyledSelect>
          </div>
          {(directionFilter !== 'all' || statusFilter !== 'all') && (
            <div className="flex items-end">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  onDirectionFilterChange('all');
                  onStatusFilterChange('all');
                }}
              >
                <FiX className="w-4 h-4 mr-1" />
                Clear Filters
              </Button>
            </div>
          )}
        </div>
      )}
    </CardHeader>
  );
}
