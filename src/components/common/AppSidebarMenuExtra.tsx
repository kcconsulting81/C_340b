import { NavLink } from 'react-router-dom';
import { SidebarMenu, SidebarMenuItem, SidebarMenuButton } from '@/components/ui/sidebar';
import { visibleWorkspaces } from '@/lib/workspaces';
import { ShieldCheck, Hospital, Pill, Briefcase, FileText, Beaker } from 'lucide-react';

const iconFor = (id: string) => {
  switch(id){
    case 'compliance': return <ShieldCheck className="shrink-0" />;
    case 'sites': return <Hospital className="shrink-0" />;
    case 'pharmacy': return <Pill className="shrink-0" />;
    case 'finance': return <Briefcase className="shrink-0" />;
    case 'policy': return <FileText className="shrink-0" />;
    case 'dataops': return <Beaker className="shrink-0" />;
    default: return <FileText className="shrink-0" />;
  }
};

export const AppSidebarMenuExtra = () => {
  const ws = visibleWorkspaces();
  return (
    <SidebarMenu>
      {ws.map(w => (
        <SidebarMenuItem key={w.id}>
          <NavLink to={w.route}>
            {({ isActive }) => (
              <SidebarMenuButton isActive={isActive} tooltip={w.label}>
                <span className="shrink-0" aria-hidden>{iconFor(w.id)}</span>
                <span className="truncate">{w.label}</span>
              </SidebarMenuButton>
            )}
          </NavLink>
        </SidebarMenuItem>
      ))}
    </SidebarMenu>
  );
};

export default AppSidebarMenuExtra;
