/**
 * The site, parsed with the exact sitekit it was made with. A file that does
 * not parse fails the build here, with the field that is wrong.
 */
import { siteSettingsSchema, siteSpecSchema, siteThemeSchema } from '@bitbaum/sitekit';
import current from '../site/current.json';

export const site = {
  spec: siteSpecSchema.parse(current.spec),
  theme: current.theme == null ? null : siteThemeSchema.parse(current.theme),
  settings: siteSettingsSchema.parse(current.settings ?? {}),
  noindex: Boolean(current.noindex),
};
