"use client";

import type { Key, ReactNode } from "react";
import { Search, X } from "lucide-react";
import { TablePagination, useTablePagination } from "@/components/dashboard/table-pagination";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface Column<T> {
  header: string;
  accessor: (row: T) => ReactNode;
  className?: string;
}

interface DataTableProps<T> {
  /** Already filtered and sorted. */
  rows: T[];
  columns: Column<T>[];
  getRowKey: (row: T) => Key;
  /** A new value starts at page one again. */
  resetKey: string;
  emptyMessage: string;
}

/** One page of rows with its pagination. */
export function DataTable<T>({ rows, columns, getRowKey, resetKey, emptyMessage }: DataTableProps<T>) {
  const pagination = useTablePagination(rows, resetKey);

  if (rows.length === 0) {
    return (
      <div className="flex h-32 items-center justify-center text-muted-foreground">
        {emptyMessage}
      </div>
    );
  }

  return (
    <>
      <TablePagination {...pagination} />
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b">
              {columns.map(({ header, className }) => (
                <th key={header} className={cn("px-4 py-3 text-left font-medium text-muted-foreground", className)}>
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pagination.rows.map((row) => (
              <tr key={getRowKey(row)} className="border-b transition-colors hover:bg-muted/50">
                {columns.map(({ header, accessor, className }) => (
                  <td key={header} className={cn("px-4 py-3", className)}>{accessor(row)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  className?: string;
}

export function SearchInput({ value, onChange, placeholder, className }: SearchInputProps) {
  return (
    <div className={cn("relative", className)}>
      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        placeholder={placeholder}
        aria-label={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="pl-9"
      />
      {value && (
        <Button
          variant="ghost"
          size="icon"
          className="absolute right-1 top-1/2 h-7 w-7 -translate-y-1/2"
          aria-label="Clear search"
          onClick={() => onChange("")}
        >
          <X className="h-3.5 w-3.5" />
        </Button>
      )}
    </div>
  );
}
