import { readFileSync } from 'node:fs';
import { compile } from '@tailwindcss/node';

const base = '/Users/jerin/Developer/nmmdstudio/nmmdstudiowebsite';
const css = readFileSync(base + '/src/index.css', 'utf8');

const { build } = await compile(css, { base, onDependency: () => {} });

const candidates = [
  // App
  'relative', 'w-full', 'overflow-hidden', 'touch-none',
  'h-svh', 'h-dvh', '[height:100dvh]',
  'flex', 'flex-col', 'h-full',
  'pt-[env(safe-area-inset-top,0px)]', 'pb-[env(safe-area-inset-bottom,0px)]',
  'pl-[env(safe-area-inset-left,0px)]', 'pr-[env(safe-area-inset-right,0px)]',
  // Footer
  'flex-none', 'grid', 'place-items-center', 'px-5', 'text-center',
  'h-[clamp(2.25rem,5dvh,3rem)]', '[@media(max-height:500px)]:h-[1.65rem]',
  'm-0', 'text-[0.8125rem]', '[@media(max-height:500px)]:text-xs', 'leading-[1.4]',
  'text-white/50', 'opacity-0', 'opacity-100',
  '[transition:opacity_0.5s_var(--ease-out)]',
  'motion-reduce:opacity-100', 'motion-reduce:transition-none', 'motion-reduce:[transition:none]',
  // Navbar
  'z-2', 'z-10', 'z-15', 'opacity-[0.22]',
  'h-[clamp(3.75rem,9.5dvh,5.5rem)]', '[@media(max-height:500px)]:h-10',
  '[contain:layout_style]', '[transform:translateZ(0)]',
  '[transition:opacity_0.6s_var(--ease-out)]',
  'px-6', 'font-stacked', 'text-[clamp(2.125rem,5.2dvh,3.125rem)]',
  '[@media(max-height:500px)]:text-[1.75rem]', 'font-extralight', 'leading-[1]',
  'tracking-[-0.05em]', 'text-neutral-100', 'no-underline', 'whitespace-nowrap',
  'py-1', 'px-2',
  '-translate-y-3', 'translate-y-0', 'translate-y-[0.4em]',
  '[transition:opacity_0.5s_var(--ease-out),translate_0.55s_var(--ease-out),scale_0.55s_var(--ease-out)]',
  'active:[transition:opacity_110ms_var(--ease-out),translate_110ms_var(--ease-out),scale_110ms_var(--ease-out)]',
  'active:[transition-duration:110ms]', 'duration-[110ms]', 'active:duration-[110ms]',
  'active:scale-x-[0.95]', 'active:scale-y-[0.92]', 'scale-x-[0.95]',
  'focus-visible:[outline:0.125rem_solid_var(--color-neutral-100)]',
  'focus-visible:[outline-offset:0.25rem]', 'focus-visible:rounded-sm', 'rounded-sm',
  'inline-block', 'whitespace-pre', 'w-0', 'invisible', 'visible',
  '[transition:opacity_0.18s_ease-out,width_0.42s_var(--ease-out),visibility_0.42s_ease-out]',
  '[transition-delay:calc((var(--count)_-_1_-_var(--i))_*_0.035s)]',
  'group/nav',
  'group-hover/nav:w-[var(--track)]', 'group-hover/nav:opacity-100', 'group-hover/nav:visible',
  'group-hover/nav:[transition:opacity_0.28s_ease-out,width_var(--letter-duration)_var(--letter-ease),visibility_0s_linear]',
  'group-hover/nav:[transition-delay:calc(var(--i)_*_var(--letter-stagger))]',
  'group-focus-visible/nav:w-[var(--track)]', 'group-focus-visible/nav:opacity-100',
  'group-focus-visible/nav:visible',
  'group-focus-visible/nav:[transition:opacity_0.28s_ease-out,width_var(--letter-duration)_var(--letter-ease),visibility_0s_linear]',
  'group-focus-visible/nav:[transition-delay:calc(var(--i)_*_var(--letter-stagger))]',
  'motion-reduce:translate-y-0',
  // Landing
  'fixed', 'inset-0', 'items-center', 'justify-center',
  '[transition:opacity_var(--exit-duration)_var(--ease-out)]',
  'motion-reduce:[transition:opacity_0.2s_linear]',
  'text-[clamp(3.5rem,11vw,5.5rem)]', 'leading-[0.9]', 'tracking-[-0.07em]',
  'delay-[0.12s]', 'delay-[0.25s]', 'delay-[0s]', 'delay-0',
  'font-studio', 'text-[clamp(1.25rem,3.2vw,2.8125rem)]', 'font-bold',
  'w-[var(--track)]',
  '[transition:opacity_var(--letter-duration)_var(--ease-out),width_var(--letter-duration)_var(--ease-out)]',
  '[transition-delay:calc(var(--i)_*_var(--letter-stagger))]',
  'motion-reduce:w-[var(--track)]',
  'hidden', 'pointer-events-none',
  'font-display',
  // Loading
  'col-start-1', 'row-start-1', 'text-[clamp(2.5rem,13vw,5.625rem)]', 'tracking-[-0.02em]',
  'align-bottom', 'pt-[0.16em]', 'px-[0.08em]', 'pb-[0.1em]',
  '-mt-[0.16em]', '-mx-[0.08em]', '-mb-[0.1em]',
  '[transition:opacity_var(--fade)_var(--ease-out)]',
  'motion-reduce:hidden', 'font-normal',
];

const out = build(candidates);
console.log(out);
