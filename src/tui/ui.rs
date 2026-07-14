//! Ratatui draw routines for the SelfOS standalone TUI.

use ratatui::layout::{Constraint, Direction, Layout, Rect};
use ratatui::style::{Color, Modifier, Style};
use ratatui::text::{Line, Span};
use ratatui::widgets::{Block, Borders, List, ListItem, Paragraph, Wrap};
use ratatui::Frame;

use super::app::{Tab, TuiState};

pub fn draw(frame: &mut Frame, state: &TuiState) {
    // Build constraints without zero-height slots so indexing stays correct.
    let constraints: Vec<Constraint> = if state.network_exposed {
        vec![
            Constraint::Length(3), // header
            Constraint::Length(5), // network warning
            Constraint::Length(6), // status
            Constraint::Length(3), // tab bar
            Constraint::Min(8),    // body
            Constraint::Length(1), // footer
        ]
    } else {
        vec![
            Constraint::Length(3), // header
            Constraint::Length(6), // status
            Constraint::Length(3), // tab bar
            Constraint::Min(8),    // body
            Constraint::Length(1), // footer
        ]
    };
    let root = Layout::default()
        .direction(Direction::Vertical)
        .constraints(constraints)
        .split(frame.area());

    let mut i = 0;
    draw_header(frame, root[i], state);
    i += 1;
    if state.network_exposed {
        draw_network_warning(frame, root[i], state);
        i += 1;
    }
    draw_status(frame, root[i], state);
    i += 1;
    draw_tabs(frame, root[i], state);
    i += 1;
    draw_body(frame, root[i], state);
    i += 1;
    draw_footer(frame, root[i], state);
}

fn draw_tabs(frame: &mut Frame, area: Rect, state: &TuiState) {
    let tabs = [
        (Tab::Services, "1 Services", '1'),
        (Tab::Logs, "2 Logs", '2'),
        (Tab::Help, "3 Help", '3'),
    ];

    let mut spans: Vec<Span> = vec![Span::raw(" ")];
    for (i, (tab, label, _key)) in tabs.iter().enumerate() {
        if i > 0 {
            spans.push(Span::styled(" │ ", Style::default().fg(Color::DarkGray)));
        }
        let active = state.tab == *tab;
        let style = if active {
            Style::default()
                .fg(Color::Black)
                .bg(Color::Cyan)
                .add_modifier(Modifier::BOLD)
        } else {
            Style::default().fg(Color::Gray)
        };
        spans.push(Span::styled(format!(" {label} "), style));
    }
    spans.push(Span::styled(
        "   Tab ⇄ cycle",
        Style::default().fg(Color::DarkGray),
    ));

    // Service count badge on Services tab when not active
    let running = state.services.iter().filter(|s| s.running).count();
    let total = state.services.len().max(1);
    if state.tab != Tab::Services {
        spans.push(Span::styled(
            format!("  ·  {running}/{total} services up"),
            Style::default().fg(Color::DarkGray),
        ));
    }

    frame.render_widget(
        Paragraph::new(Line::from(spans)).block(
            Block::default()
                .borders(Borders::ALL)
                .border_style(Style::default().fg(Color::DarkGray))
                .title(" tabs "),
        ),
        area,
    );
}

fn draw_network_warning(frame: &mut Frame, area: Rect, state: &TuiState) {
    let style = Style::default()
        .bg(Color::Red)
        .fg(Color::White)
        .add_modifier(Modifier::BOLD);
    let lines = vec![
        Line::from(Span::styled(
            " ⚠  NETWORK EXPOSED — NOT LOCAL-ONLY  ⚠ ",
            style,
        )),
        Line::from(Span::styled(
            format!(
                "  Listening on HOST={} (all/network interfaces). Other devices on your LAN can reach this API.",
                state.host
            ),
            style,
        )),
        Line::from(Span::styled(
            "  SelfOS is designed to stay on this machine. Use HOST=127.0.0.1 (default) for local-only.",
            style,
        )),
        Line::from(Span::styled(
            format!(
                "  Local URL: http://127.0.0.1:{}   ·   Fix: HOST=127.0.0.1 make run-tui",
                state.port
            ),
            style,
        )),
    ];
    frame.render_widget(
        Paragraph::new(lines).block(
            Block::default()
                .borders(Borders::ALL)
                .border_style(Style::default().fg(Color::Red).bg(Color::Red))
                .style(Style::default().bg(Color::Red)),
        ),
        area,
    );
}

fn draw_header(frame: &mut Frame, area: Rect, state: &TuiState) {
    let status = if state.server_error.is_some() {
        Span::styled(
            " ● ERROR ",
            Style::default().fg(Color::Red).add_modifier(Modifier::BOLD),
        )
    } else if state.network_exposed {
        Span::styled(
            " ● EXPOSED ",
            Style::default().fg(Color::Red).add_modifier(Modifier::BOLD),
        )
    } else if state.healthy {
        Span::styled(
            " ● LOCAL ",
            Style::default()
                .fg(Color::Green)
                .add_modifier(Modifier::BOLD),
        )
    } else {
        Span::styled(
            " ● STARTING ",
            Style::default()
                .fg(Color::Yellow)
                .add_modifier(Modifier::BOLD),
        )
    };

    let locality = if state.network_exposed {
        Span::styled(
            "  NETWORK BIND",
            Style::default().fg(Color::Red).add_modifier(Modifier::BOLD),
        )
    } else {
        Span::styled("  local-only", Style::default().fg(Color::Green))
    };

    let title = Line::from(vec![
        Span::styled(
            " SelfOS ",
            Style::default()
                .fg(Color::Cyan)
                .add_modifier(Modifier::BOLD),
        ),
        status,
        Span::raw(format!("  {}", state.listen_url)),
        locality,
        Span::raw("  "),
        Span::styled(
            format!("up {}", format_uptime(state.uptime_secs)),
            Style::default().fg(Color::DarkGray),
        ),
    ]);

    let border = if state.network_exposed {
        Style::default().fg(Color::Red)
    } else {
        Style::default().fg(Color::Cyan)
    };

    let block = Block::default()
        .borders(Borders::ALL)
        .border_style(border)
        .title(" standalone server ");
    frame.render_widget(Paragraph::new(title).block(block), area);
}

fn draw_status(frame: &mut Frame, area: Rect, state: &TuiState) {
    let ui_label = if state.embed_frontend {
        "embedded UI"
    } else {
        "API only"
    };
    let bind_style = if state.network_exposed {
        Style::default().fg(Color::Red).add_modifier(Modifier::BOLD)
    } else {
        Style::default().fg(Color::Green)
    };
    let lines = vec![
        Line::from(vec![
            Span::styled("Listen   ", Style::default().fg(Color::DarkGray)),
            Span::styled(format!("{}:{}", state.host, state.port), bind_style),
            Span::raw("   "),
            Span::styled("Scope    ", Style::default().fg(Color::DarkGray)),
            if state.network_exposed {
                Span::styled(
                    "NETWORK (not local-only)",
                    Style::default().fg(Color::Red).add_modifier(Modifier::BOLD),
                )
            } else {
                Span::styled("local-only (loopback)", Style::default().fg(Color::Green))
            },
        ]),
        Line::from(vec![
            Span::styled("Database ", Style::default().fg(Color::DarkGray)),
            Span::raw(state.database_url.clone()),
            Span::raw("   "),
            Span::styled("Mode     ", Style::default().fg(Color::DarkGray)),
            Span::raw(ui_label),
        ]),
        Line::from(vec![
            Span::styled("WebSocket ", Style::default().fg(Color::DarkGray)),
            Span::raw(format!("{} connections", state.websocket_connections)),
            Span::raw("   "),
            Span::styled("Health   ", Style::default().fg(Color::DarkGray)),
            if state.healthy {
                Span::styled("ok", Style::default().fg(Color::Green))
            } else if let Some(err) = &state.health_message {
                Span::styled(err.clone(), Style::default().fg(Color::Yellow))
            } else {
                Span::styled("pending", Style::default().fg(Color::Yellow))
            },
        ]),
        Line::from(vec![
            Span::styled("Swagger  ", Style::default().fg(Color::DarkGray)),
            Span::raw(format!("http://127.0.0.1:{}/swagger-ui/", state.port)),
        ]),
    ];

    let block = Block::default().borders(Borders::ALL).title(" status ");
    frame.render_widget(
        Paragraph::new(lines).block(block).wrap(Wrap { trim: true }),
        area,
    );
}

fn draw_body(frame: &mut Frame, area: Rect, state: &TuiState) {
    match state.tab {
        Tab::Services => draw_services(frame, area, state),
        Tab::Logs => draw_logs(frame, area, state),
        Tab::Help => draw_help(frame, area),
    }
}

fn draw_services(frame: &mut Frame, area: Rect, state: &TuiState) {
    let chunks = Layout::default()
        .direction(Direction::Vertical)
        .constraints([Constraint::Min(4), Constraint::Length(3)])
        .split(area);

    let items: Vec<ListItem> = state
        .services
        .iter()
        .enumerate()
        .map(|(idx, svc)| {
            let selected = idx == state.selected_service;
            let (dot, color) = if svc.running {
                ("●", Color::Green)
            } else {
                ("○", Color::DarkGray)
            };
            let key = svc
                .toggle_key
                .map(|k| format!("[{k}]"))
                .unwrap_or_else(|| "   ".into());
            let controllable = if svc.controllable {
                ""
            } else {
                " (fixed)"
            };
            let line = Line::from(vec![
                Span::styled(
                    format!(" {dot} "),
                    Style::default().fg(color).add_modifier(Modifier::BOLD),
                ),
                Span::styled(
                    format!("{:10}", svc.name),
                    Style::default().add_modifier(Modifier::BOLD),
                ),
                Span::styled(
                    if svc.running { " ON  " } else { " OFF " },
                    Style::default().fg(color),
                ),
                Span::raw(format!(" :{:<5} ", svc.port)),
                Span::styled(key, Style::default().fg(Color::Cyan)),
                Span::raw(format!("  {}{controllable}", svc.detail)),
            ]);
            let style = if selected {
                Style::default()
                    .bg(Color::Rgb(30, 40, 50))
                    .add_modifier(Modifier::BOLD)
            } else {
                Style::default()
            };
            ListItem::new(line).style(style)
        })
        .collect();

    let list = List::new(items).block(
        Block::default()
            .borders(Borders::ALL)
            .title(format!(
                " services ({}/{})  ·  ↑↓/jk  ·  Space toggle  ·  a API  ·  m MCP  ·  f frontend  ·  s SSH ",
                state.services.iter().filter(|s| s.running).count(),
                state.services.len()
            ))
            .border_style(Style::default().fg(Color::Cyan)),
    );
    frame.render_widget(list, chunks[0]);

    let note = state
        .service_note
        .clone()
        .or_else(|| {
            state
                .services
                .get(state.selected_service)
                .and_then(|s| s.note.clone())
        })
        .unwrap_or_else(|| {
            "Select a service and press Space to enable/disable (including API)."
                .into()
        });
    frame.render_widget(
        Paragraph::new(note)
            .block(Block::default().borders(Borders::ALL).title(" action "))
            .style(Style::default().fg(Color::Gray)),
        chunks[1],
    );
}

fn draw_logs(frame: &mut Frame, area: Rect, state: &TuiState) {
    let items: Vec<ListItem> = state
        .log_lines
        .iter()
        .rev()
        .take(area.height.saturating_sub(2) as usize)
        .map(|line| {
            let style = if line.contains("ERROR") || line.contains("error") {
                Style::default().fg(Color::Red)
            } else if line.contains("WARN") || line.contains("warn") {
                Style::default().fg(Color::Yellow)
            } else if line.contains("INFO") {
                Style::default().fg(Color::Gray)
            } else {
                Style::default()
            };
            ListItem::new(Line::from(Span::styled(line.clone(), style)))
        })
        .collect();

    let title = format!(" logs ({} lines) ", state.log_lines.len());
    let list = List::new(items).block(
        Block::default()
            .borders(Borders::ALL)
            .title(title)
            .border_style(Style::default().fg(Color::DarkGray)),
    );
    frame.render_widget(list, area);
}

fn draw_help(frame: &mut Frame, area: Rect) {
    let text = vec![
        Line::from(Span::styled(
            "Local-only by default",
            Style::default()
                .fg(Color::Green)
                .add_modifier(Modifier::BOLD),
        )),
        Line::from("  HOST defaults to 127.0.0.1 — only this machine can connect."),
        Line::from("  If you set HOST=0.0.0.0 a RED warning banner appears (network exposed)."),
        Line::from(""),
        Line::from(Span::styled(
            "Keys",
            Style::default()
                .fg(Color::Cyan)
                .add_modifier(Modifier::BOLD),
        )),
        Line::from("  q / Ctrl+C   Quit entirely (stops this process)"),
        Line::from("  Tab          Cycle tabs  (Services → Logs → Help)"),
        Line::from("  1            Services tab  (API · Frontend · MCP · SSH)"),
        Line::from("  2 / l        Logs tab"),
        Line::from("  3 / ? / h    Help"),
        Line::from("  r            Refresh health + service probes"),
        Line::from("  j/k · ↑/↓    Select service"),
        Line::from("  Space/Enter  Toggle selected service"),
        Line::from("  a            Toggle HTTP API (:8070) — frees port when off"),
        Line::from("  m            Toggle MCP HTTP (:8072)"),
        Line::from("  f            Toggle Vite frontend (:8071)"),
        Line::from("  s            Toggle SSH test docker (:2222)"),
        Line::from(""),
        Line::from(Span::styled(
            "MCP",
            Style::default()
                .fg(Color::Cyan)
                .add_modifier(Modifier::BOLD),
        )),
        Line::from("  Always listed under Services. Start with m — serves Grok/Cursor tools on :8072."),
        Line::from("  Needs repo mcp/ + bun. Local-only (127.0.0.1)."),
    ];
    frame.render_widget(
        Paragraph::new(text)
            .block(Block::default().borders(Borders::ALL).title(" help "))
            .wrap(Wrap { trim: false }),
        area,
    );
}

fn draw_footer(frame: &mut Frame, area: Rect, state: &TuiState) {
    let tab = match state.tab {
        Tab::Services => "services",
        Tab::Logs => "logs",
        Tab::Help => "help",
    };
    let running = state.services.iter().filter(|s| s.running).count();
    let total = state.services.len();
    let msg = if let Some(err) = &state.server_error {
        format!(" error: {err}  |  q quit ")
    } else if state.network_exposed {
        format!(
            " ⚠ EXPOSED on {}  ·  {tab}  ·  {running}/{total} up  ·  use HOST=127.0.0.1 for local-only  ·  q quit ",
            state.host
        )
    } else {
        format!(
            " local-only  ·  tab:{tab}  ·  {running}/{total} up  ·  Tab cycle  ·  1/2/3  ·  m MCP  ·  f UI  ·  s SSH  ·  q quit "
        )
    };
    let style = if state.network_exposed {
        Style::default()
            .fg(Color::White)
            .bg(Color::Red)
            .add_modifier(Modifier::BOLD)
    } else {
        Style::default().fg(Color::DarkGray)
    };
    frame.render_widget(Paragraph::new(msg).style(style), area);
}

fn format_uptime(secs: u64) -> String {
    let h = secs / 3600;
    let m = (secs % 3600) / 60;
    let s = secs % 60;
    if h > 0 {
        format!("{h:02}:{m:02}:{s:02}")
    } else {
        format!("{m:02}:{s:02}")
    }
}
