import os
import sys
from reportlab.lib.pagesizes import letter
from reportlab.lib.units import inch
from reportlab.lib.colors import HexColor
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT, TA_JUSTIFY
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, Image, KeepTogether, PageBreak, HRFlowable
)
from reportlab.pdfgen import canvas
import pypdfium2 as pdfium

# Define color palette
PRIMARY = HexColor("#0F4C3A")      # Deep Emerald
PRIMARY_DARK = HexColor("#072AC8") # Accent Blue/Dark
ACCENT_GREEN = HexColor("#10B981") # Bright Mint Green
DARK_TEXT = HexColor("#1E293B")    # Slate 800
MUTED_TEXT = HexColor("#64748B")   # Slate 500
BG_TINT = HexColor("#F0FDF4")      # Mint Tint
CARD_BG = HexColor("#F8FAFC")      # Slate 50 Tint
BORDER_COLOR = HexColor("#E2E8F0") # Slate 200
TAG_BG = HexColor("#DCFCE7")       # Light Emerald Badge

class NumberedCanvas(canvas.Canvas):
    def __init__(self, *args, **kwargs):
        super(NumberedCanvas, self).__init__(*args, **kwargs)
        self._saved_page_states = []

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        num_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self.draw_page_decorations(num_pages)
            super(NumberedCanvas, self).showPage()
        super(NumberedCanvas, self).save()

    def draw_page_decorations(self, page_count):
        self.saveState()
        
        # Header (Top Bar)
        self.setFillColor(PRIMARY)
        self.rect(0, 10.6 * inch, 8.5 * inch, 0.4 * inch, fill=True, stroke=False)
        
        self.setFillColor(HexColor("#FFFFFF"))
        self.setFont("Helvetica-Bold", 10)
        self.drawString(0.5 * inch, 10.75 * inch, "ROUTEWISE")
        self.setFont("Helvetica", 9)
        self.drawString(1.55 * inch, 10.75 * inch, "|  Problem Understanding & Solution Proposal")
        
        self.drawRightString(8.0 * inch, 10.75 * inch, "SS2 - Greener Commute Planner")
        
        # Footer (Bottom Bar)
        self.setStrokeColor(BORDER_COLOR)
        self.setLineWidth(0.75)
        self.line(0.5 * inch, 0.5 * inch, 8.0 * inch, 0.5 * inch)
        
        self.setFillColor(MUTED_TEXT)
        self.setFont("Helvetica", 8)
        self.drawString(0.5 * inch, 0.35 * inch, "Confidential — Society & Sustainability Challenge Submission")
        
        page_text = f"Page {self._pageNumber} of {page_count}"
        self.drawRightString(8.0 * inch, 0.35 * inch, page_text)
        
        self.restoreState()

def create_pdf(filename="Problem_Understanding_and_Solution_RouteWise.pdf"):
    doc = SimpleDocTemplate(
        filename,
        pagesize=letter,
        leftMargin=0.5 * inch,
        rightMargin=0.5 * inch,
        topMargin=0.6 * inch,
        bottomMargin=0.6 * inch
    )
    
    styles = getSampleStyleSheet()
    
    # Custom styles
    title_style = ParagraphStyle(
        'DocTitle',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=20,
        leading=24,
        textColor=PRIMARY,
        spaceAfter=4
    )
    
    subtitle_style = ParagraphStyle(
        'DocSubTitle',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=11,
        leading=15,
        textColor=MUTED_TEXT,
        spaceAfter=12
    )

    h1_style = ParagraphStyle(
        'Heading1_Custom',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=13,
        leading=17,
        textColor=PRIMARY,
        spaceBefore=10,
        spaceAfter=6
    )

    h2_style = ParagraphStyle(
        'Heading2_Custom',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=10.5,
        leading=14,
        textColor=DARK_TEXT,
        spaceBefore=6,
        spaceAfter=4
    )

    body_style = ParagraphStyle(
        'Body_Custom',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=9,
        leading=12.5,
        textColor=DARK_TEXT,
        alignment=TA_LEFT,
        spaceAfter=6
    )

    body_bold = ParagraphStyle(
        'Body_Bold',
        parent=body_style,
        fontName='Helvetica-Bold'
    )

    callout_style = ParagraphStyle(
        'CalloutText',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=8.5,
        leading=12,
        textColor=HexColor("#065F46")
    )

    caption_style = ParagraphStyle(
        'ImageCaption',
        parent=styles['Normal'],
        fontName='Helvetica-Oblique',
        fontSize=8,
        leading=11,
        textColor=MUTED_TEXT,
        alignment=TA_CENTER,
        spaceBefore=3,
        spaceAfter=8
    )

    story = []

    # ----------------------------------------------------
    # PAGE 1: Problem Statement & Deep Understanding
    # ----------------------------------------------------
    
    # Document Header Box
    header_data = [
        [
            Paragraph("<b>PROJECT ROUTEWISE</b><br/><font size=8 color='#64748B'>Multimodal Urban Mobility Intelligence Platform</font>", body_style),
            Paragraph("<b>CHALLENGE TOPIC:</b> SS2 – Greener Commute Planner<br/><b>CATEGORY:</b> Society and Sustainability", ParagraphStyle('RightHead', parent=body_style, alignment=TA_RIGHT))
        ]
    ]
    header_table = Table(header_data, colWidths=[3.75*inch, 3.75*inch])
    header_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), CARD_BG),
        ('BOX', (0,0), (-1,-1), 1, BORDER_COLOR),
        ('PADDING', (0,0), (-1,-1), 8),
        ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
    ]))
    story.append(header_table)
    story.append(Spacer(1, 10))

    story.append(Paragraph("Problem Understanding & Proposed Solution", title_style))
    story.append(Paragraph("Addressing Urban Carbon Footprints through Multimodal Intelligence & Transparent Route Optimization", subtitle_style))
    story.append(HRFlowable(width="100%", thickness=1, color=PRIMARY, spaceBefore=0, spaceAfter=10))

    # Section 1: Problem Statement Analysis
    story.append(Paragraph("1. Problem Statement Analysis (SS2 - Greener Commute Planner)", h1_style))
    
    prob_p1 = ("<b>The Core Challenge:</b> Urban commuters overwhelmingly select transit routes based solely on <b>travel duration</b>, "
               "completely ignoring <b>financial cost</b> and <b>carbon emissions (CO₂)</b>. "
               "Existing navigation tools (e.g., standard GPS apps) prioritize speed above all else, driving high reliance on private motor vehicles and ride-hailing services. "
               "This behavior directly escalates urban traffic congestion, air pollution, and individual carbon footprints.")
    story.append(Paragraph(prob_p1, body_style))

    # Key Problem Drivers Table
    drivers_data = [
        [Paragraph("<b>Problem Dimension</b>", body_bold), Paragraph("<b>Real-World Friction & Impact</b>", body_bold), Paragraph("<b>Root Cause</b>", body_bold)],
        [
            Paragraph("<b>Duration-Only Bias</b>", body_style),
            Paragraph("Navigational apps default to fastest travel time, obscuring green transit choices.", body_style),
            Paragraph("Algorithmic focus on speed over sustainability.", body_style)
        ],
        [
            Paragraph("<b>Opaque Carbon Footprint</b>", body_style),
            Paragraph("Commuters have zero real-time visibility into CO₂ generated per trip mode.", body_style),
            Paragraph("Absence of well-to-wheel emissions data integration.", body_style)
        ],
        [
            Paragraph("<b>Unclear Transit Fares</b>", body_style),
            Paragraph("Public transit fares are fragmented or missing, causing user hesitation.", body_style),
            Paragraph("Lack of unified fare API standards across operators.", body_style)
        ]
    ]
    drivers_table = Table(drivers_data, colWidths=[1.8*inch, 3.7*inch, 2.0*inch])
    drivers_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), BG_TINT),
        ('TEXTCOLOR', (0,0), (-1,0), PRIMARY),
        ('BOX', (0,0), (-1,-1), 0.5, BORDER_COLOR),
        ('INNERGRID', (0,0), (-1,-1), 0.5, BORDER_COLOR),
        ('PADDING', (0,0), (-1,-1), 5),
        ('VALIGN', (0,0), (-1,-1), 'TOP'),
    ]))
    story.append(drivers_table)
    story.append(Spacer(1, 10))

    # Screenshot 1: Overview Dashboard Snapshot
    img1_path = r"video-production\tmp\cap-check\01-overview.png"
    if os.path.exists(img1_path):
        img1 = Image(img1_path, width=7.5*inch, height=3.2*inch)
        story.append(img1)
        story.append(Paragraph("Figure 1: RouteWise Platform Overview — Comparing Public Transit, Active Mobility, and Driving across Time, Cost, and CO₂", caption_style))

    story.append(PageBreak())

    # ----------------------------------------------------
    # PAGE 2: Proposed Solution & Technical Architecture
    # ----------------------------------------------------
    story.append(Paragraph("2. Proposed Solution: Project RouteWise", h1_style))
    
    sol_p1 = ("<b>RouteWise</b> is a high-performance multimodal urban mobility intelligence platform designed to eliminate carbon blindness in daily navigation. "
              "By aggregating real-time public transit feeds (GTFS/GTFS-RT), active transport (cycling/walking), and driving models, RouteWise empowers commuters to make conscious, cost-effective, and low-emission journey choices.")
    story.append(Paragraph(sol_p1, body_style))

    # 3 Key Solution Pillars
    pillars_data = [
        [
            Paragraph("<b>1. Tri-Factor Multimodal Routing</b><br/><font color='#64748B'>Evaluates public transit, driving, walking, and cycling side-by-side across Duration (min), Fares (₹/$), and CO₂ (g/km).</font>", body_style),
            Paragraph("<b>2. Dynamic Priority Engine</b><br/><font color='#64748B'>Allows users to customize weighting: Greenest (Lowest CO₂), Cheapest (Lowest Cost), Fastest Time, or Minimal Transfers.</font>", body_style),
            Paragraph("<b>3. Transparent Data Freshness</b><br/><font color='#64748B'>Provides explicit indicators (LIVE, SCHEDULED, ESTIMATED) and never fabricates missing fares (displays 'Fare Unavailable').</font>", body_style)
        ]
    ]
    pillars_table = Table(pillars_data, colWidths=[2.45*inch, 2.45*inch, 2.45*inch])
    pillars_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), CARD_BG),
        ('BOX', (0,0), (-1,-1), 1, BORDER_COLOR),
        ('PADDING', (0,0), (-1,-1), 8),
        ('VALIGN', (0,0), (-1,-1), 'TOP'),
    ]))
    story.append(pillars_table)
    story.append(Spacer(1, 10))

    story.append(Paragraph("System Architecture & Data Engine", h2_style))
    arch_text = ("<b>Modular Full-Stack Design:</b> Built with Next.js (App Router), TypeScript, and Tailwind CSS. "
                 "The geospatial engine utilizes MapLibre GL JS with OpenFreeMap vector tiles, guaranteeing zero API lock-in and complete privacy. "
                 "The core engine calculates deterministic well-to-wheel emissions factors and handles GTFS schedule feeds alongside live bus telemetry.")
    story.append(Paragraph(arch_text, body_style))
    story.append(Spacer(1, 6))

    # Screenshots 2 & 3: Planner Details and Live Radar
    img2_path = r"video-production\tmp\cap-check\02-planner-detail.png"
    img3_path = r"video-production\tmp\cap-check\03-live-radar.png"
    
    if os.path.exists(img2_path) and os.path.exists(img3_path):
        img2 = Image(img2_path, width=3.65*inch, height=2.1*inch)
        img3 = Image(img3_path, width=3.65*inch, height=2.1*inch)
        
        img_table = Table([[img2, img3]], colWidths=[3.75*inch, 3.75*inch])
        img_table.setStyle(TableStyle([
            ('PADDING', (0,0), (-1,-1), 2),
            ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
            ('ALIGN', (0,0), (-1,-1), 'CENTER'),
        ]))
        story.append(img_table)
        story.append(Paragraph("Figure 2: (Left) Multimodal Planner showing carbon savings & fare breakdown. (Right) Live Transit Radar with sub-second telemetry.", caption_style))

    story.append(PageBreak())

    # ----------------------------------------------------
    # PAGE 3: Real-World Impact, Metrics & Evaluation Alignment
    # ----------------------------------------------------
    story.append(Paragraph("3. Impact Analysis & Sustainability Framework", h1_style))

    # Screenshot 4: Impact Studio
    img4_path = r"video-production\tmp\cap-check\04-impact.png"
    if os.path.exists(img4_path):
        img4 = Image(img4_path, width=7.5*inch, height=2.6*inch)
        story.append(img4)
        story.append(Paragraph("Figure 3: Carbon Impact Studio — 'Bus vs. Cars' Modal Shift Counterfactual Model & Carbon Offsets", caption_style))

    story.append(Spacer(1, 4))
    story.append(Paragraph("Quantifiable Environmental & User Benefits", h2_style))

    impact_data = [
        [Paragraph("<b>Metric / Dimension</b>", body_bold), Paragraph("<b>RouteWise Innovation</b>", body_bold), Paragraph("<b>Quantifiable Target Impact</b>", body_bold)],
        [
            Paragraph("<b>Carbon Mitigation</b>", body_style),
            Paragraph("Well-to-wheel CO₂ comparison across all travel modes per trip segment.", body_style),
            Paragraph("<b>350 kg CO₂ saved</b> per user/year by shifting 20% trips to bus/metro.", body_style)
        ],
        [
            Paragraph("<b>Financial Savings</b>", body_style),
            Paragraph("Transparent fare calculation including fuel cost estimates for cars.", body_style),
            Paragraph("<b>45-60% cost reduction</b> for commuters switching from cabs to public transit.", body_style)
        ],
        [
            Paragraph("<b>Data Transparency</b>", body_style),
            Paragraph("Explicit data quality badges (LIVE, ESTIMATED) preventing user misdirection.", body_style),
            Paragraph("<b>100% data integrity</b> — no fabricated ₹0 fares or fake live statuses.", body_style)
        ]
    ]
    impact_table = Table(impact_data, colWidths=[1.8*inch, 3.4*inch, 2.3*inch])
    impact_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), BG_TINT),
        ('TEXTCOLOR', (0,0), (-1,0), PRIMARY),
        ('BOX', (0,0), (-1,-1), 0.5, BORDER_COLOR),
        ('INNERGRID', (0,0), (-1,-1), 0.5, BORDER_COLOR),
        ('PADDING', (0,0), (-1,-1), 5),
        ('VALIGN', (0,0), (-1,-1), 'TOP'),
    ]))
    story.append(impact_table)
    story.append(Spacer(1, 8))

    story.append(Paragraph("Alignment with Challenge Evaluation Guidelines", h2_style))
    
    eval_text = ("<b>1. Topic Specificity:</b> Perfectly fulfills SS2 (Greener Commute Planner) by solving travel time bias through real-time carbon & cost comparison.<br/>"
                 "<b>2. Real-World Feasibility:</b> Uses standard GTFS open datasets and OpenStreetMap tiles; operates without costly proprietary API locks.<br/>"
                 "<b>3. Scalability & Extensibility:</b> Modular Next.js provider adapters allow seamless integration of new city transit feeds worldwide.")
    
    eval_box = Table([[Paragraph(eval_text, callout_style)]], colWidths=[7.5*inch])
    eval_box.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), TAG_BG),
        ('BOX', (0,0), (-1,-1), 1, ACCENT_GREEN),
        ('PADDING', (0,0), (-1,-1), 8),
        ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
    ]))
    story.append(eval_box)

    doc.build(story, canvasmaker=NumberedCanvas)
    print(f"Successfully generated {filename}")

if __name__ == "__main__":
    create_pdf()
