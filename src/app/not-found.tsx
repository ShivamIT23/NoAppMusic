import type { Metadata } from 'next';
import NotFoundClient from '@/components/NotFoundClient';

export const metadata: Metadata = {
  title: '404 — Oops, wrong track | NoAppMusic',
  description: 'This page skipped a beat. Head back to NoAppMusic to keep playing your local library offline.'
};

export default function NotFound() {
  return <NotFoundClient />;
}
