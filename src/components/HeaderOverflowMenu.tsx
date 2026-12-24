'use client';

import { useState } from 'react';
import Link from 'next/link';
import Box from '@mui/material/Box';
import Divider from '@mui/material/Divider';
import ListItemIcon from '@mui/material/ListItemIcon';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import FiberManualRecordRoundedIcon from '@mui/icons-material/FiberManualRecordRounded';
import KeyboardRoundedIcon from '@mui/icons-material/KeyboardRounded';
import LibraryMusicRoundedIcon from '@mui/icons-material/LibraryMusicRounded';
import MenuRoundedIcon from '@mui/icons-material/MenuRounded';
import UploadFileRoundedIcon from '@mui/icons-material/UploadFileRounded';
import ExtensionRoundedIcon from '@mui/icons-material/ExtensionRounded';
import WorkspacePremiumRoundedIcon from '@mui/icons-material/WorkspacePremiumRounded';

export default function HeaderOverflowMenu() {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const [statusLabel, setStatusLabel] = useState<string>('Local Ready');

  const openMenu = (el: HTMLElement) => {
    const live = document.getElementById('offlineStatusLabel')?.textContent?.trim();
    if (live) setStatusLabel(live);
    setAnchorEl(el);
  };

  const triggerById = (id: string) => {
    setAnchorEl(null);
    const el = document.getElementById(id);
    if (el) el.click();
  };

  return (
    <>
      <Tooltip title="More options (Add Files, Pricing, Shortcuts)" arrow>
        <button
          type="button"
          className="icon-btn header-menu-trigger"
          aria-label="Open more options menu"
          aria-haspopup="menu"
          aria-expanded={Boolean(anchorEl)}
          onClick={e => openMenu(e.currentTarget)}
        >
          <MenuRoundedIcon sx={{ fontSize: 21 }} />
        </button>
      </Tooltip>

      <Menu
        anchorEl={anchorEl}
        open={Boolean(anchorEl)}
        onClose={() => setAnchorEl(null)}
        transformOrigin={{ horizontal: 'right', vertical: 'top' }}
        anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
        slotProps={{ paper: { sx: { minWidth: 220, mt: 1, p: 0.75 } } }}
      >
        <MenuItem
          onClick={() => triggerById('mobileSidebarToggleBtn')}
          sx={{ borderRadius: 2, py: 1.05 }}
        >
          <ListItemIcon>
            <LibraryMusicRoundedIcon fontSize="small" />
          </ListItemIcon>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>
            Playlists &amp; Library Drawer
          </Typography>
        </MenuItem>

        <MenuItem
          onClick={() => triggerById('offlineStatusPill')}
          sx={{ borderRadius: 2, py: 1.05 }}
        >
          <ListItemIcon>
            <FiberManualRecordRoundedIcon color="primary" sx={{ fontSize: 13, ml: 0.35 }} />
          </ListItemIcon>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="body2" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
              {statusLabel}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Local folders &amp; offline mode
            </Typography>
          </Box>
        </MenuItem>

        <Divider className="hm-show-md" sx={{ my: 0.6 }} />

        <MenuItem
          className="hm-show-md"
          onClick={() => triggerById('uploadLocalTopBtn')}
          sx={{ borderRadius: 2, py: 1.05 }}
        >
          <ListItemIcon>
            <UploadFileRoundedIcon fontSize="small" />
          </ListItemIcon>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            Add Audio Files
          </Typography>
        </MenuItem>

        <MenuItem
          className="hide-mobile"
          component={Link}
          href="/extension"
          onClick={() => setAnchorEl(null)}
          sx={{ borderRadius: 2, py: 1.05 }}
        >
          <ListItemIcon>
            <ExtensionRoundedIcon fontSize="small" />
          </ListItemIcon>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            Browser Extension
          </Typography>
        </MenuItem>

        <MenuItem
          className="hm-show-md"
          component={Link}
          href="/pricing"
          onClick={() => setAnchorEl(null)}
          sx={{ borderRadius: 2, py: 1.05 }}
        >
          <ListItemIcon>
            <WorkspacePremiumRoundedIcon fontSize="small" />
          </ListItemIcon>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            Pricing
          </Typography>
        </MenuItem>

        <MenuItem
          className="hm-show-sm"
          onClick={() => triggerById('shortcutsTopBtn')}
          sx={{ borderRadius: 2, py: 1.05 }}
        >
          <ListItemIcon>
            <KeyboardRoundedIcon fontSize="small" />
          </ListItemIcon>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            Keyboard Shortcuts
          </Typography>
        </MenuItem>
      </Menu>
    </>
  );
}
