# GSN Scenario-Based Costing Framework

Prepared for: Founder review, then Stella/Steliana input  
Prepared on: 17 September 2026  
Status: First working costing framework  
Purpose: Convert GSN customer discovery data into recommended pricing scenarios

## 1. Purpose

This document turns the GSN costing background into a practical costing framework.

The earlier background document explains why GSN pricing cannot be treated as a simple app subscription. This framework explains how GSN can move from customer discovery data into an actual price recommendation.

The goal is that after a Zoom call, meeting, or customer discovery session, GSN should be able to answer:

- what type of customer this is;
- what features they need;
- how many members they have;
- whether they are weak, ordinary, growing, commercial, institutional, or sponsor-backed;
- which services should be included;
- which services should be paid by the organization;
- which services should be paid by members;
- which services should be sponsor-funded;
- what monthly, annual, or custom cost should be recommended;
- what conditions should trigger review or repricing.

This is not yet the final approved price list. It is the working architecture for building the final GSN costing model.

## 2. Pricing Principle

GSN pricing should be fair, flexible, and sustainable.

The standard reference price for a normal Community Domain can begin around GBP 25 per month, but the final price must be adjusted by real customer discovery data.

The pricing model should protect four things:

- access for weak but valuable communities;
- sustainability for GSN;
- fair contribution from organizations that benefit commercially;
- revenue from add-ons, verification, shops, VAULT, sponsorship, and growth.

The plain rule is:

```text
GSN should keep the door open at a low cost,
but should not give unlimited operational burden away for free.
```

## 3. Customer Discovery Inputs

Every serious costing recommendation should begin with discovery data.

The discovery form should collect:

| Input | Why It Matters |
|---|---|
| Organization name | Identifies the customer. |
| Organization type | School, faith body, charity, association, business, university, cooperative, market group, NGO, or other. |
| Country/region | Affordability, payment norms, and sponsor opportunities differ by region. |
| Economic strength | Prevents weak and wealthy organizations from being priced the same. |
| Commercial activity | Some organizations operate as commercial ventures even if they use charity or faith language. |
| Current member count | Determines likely scale. |
| Expected active users | More useful than total member count for support and usage load. |
| Expected 6-12 month growth | Helps set review conditions. |
| Main problem to solve | Confirms whether GSN is essential, optional, or experimental. |
| Required features | Determines package and add-ons. |
| Standard shops needed | Determines whether included shop capacity is enough. |
| Extra shops needed | Determines paid shop add-on revenue. |
| VAULT shops needed | Determines private-shop payment route. |
| Verification need | Determines whether Verification Credits are required. |
| Who pays for verification | Member, organization, sponsor, charity, or grant body. |
| Support level | Self-service, assisted onboarding, managed support, or custom. |
| Payment route | Monthly, annual, multi-year, direct debit, sponsor, grant, charity, or member-paid. |
| Ability to pay | Helps decide discount, sponsorship, or standard pricing. |
| Sponsor potential | Identifies whether GSN Impact Partnerships should be involved. |
| Feedback/case-study value | May justify pilot pricing. |
| Risk level | Higher-risk deployments may require verification, admin review, or higher support cost. |

## 4. Customer Classification

After discovery, customers should be classified into one of the following groups.

| Class | Description | Pricing Direction |
|---|---|---|
| Free or sponsored social-impact community | Valuable community with little or no ability to pay. | GBP 0 to GBP 5, usually sponsor/grant/member-funded. |
| Weak community | Low-income group with limited revenue but real community value. | GBP 5 range, with paid add-ons or sponsor support. |
| Light education/community customer | Small school, student group, local association, or community project. | GBP 5 to GBP 10. |
| Small organized group | Structured group that can pay modestly. | GBP 10 to GBP 15. |
| Standard Community Domain | Normal community or organization using core GSN structure. | Around GBP 25. |
| Growth community | Larger or more active group using more features or member capacity. | GBP 25 to GBP 30+. |
| Commercial faith/community organization | Faith or community body operating with commercial strength. | Standard, growth, or custom pricing. |
| Corporate/institutional customer | Larger organization, university, corporate body, NGO, or multi-branch structure. | Custom. |
| Managed deployment | Customer needs heavy onboarding, reporting, admin, or support. | Custom or add-on support pricing. |

## 5. Community Domain Base Pricing

The Community Domain is the base paid structure for an organization inside GSN.

It includes the official GSN community operating space, basic identity, bulletin, dashboard, basic owner controls, basic member access, basic maintenance, and standard updates.

Working monthly base ranges:

| Community Domain Type | Monthly Range |
|---|---:|
| Sponsored / strategic free access | GBP 0 |
| Very weak community | GBP 5 |
| School / light community | GBP 5 to GBP 10 |
| Small organized group | GBP 10 to GBP 15 |
| Standard Community Domain | GBP 25 |
| Larger active community | GBP 25 to GBP 30+ |
| Institutional / corporate / custom | Custom |

The GBP 25 figure is the standard anchor. It is not a universal fixed price.

## 6. Member-Based Scaling

Member count should affect pricing because GSN support, traffic, data, complaints, verification volume, and admin responsibility increase with active usage.

Working member bands:

| Active Members | Adjustment |
|---:|---|
| 1-50 | Included in base band. |
| 51-100 | Small increase or review marker. |
| 101-250 | Growth band review. |
| 251-500 | Higher pricing or managed package review. |
| 500+ | Custom or institutional pricing. |

The member band does not need to punish growth immediately, but it should trigger review.

Recommended review rule:

```text
If active member count doubles or crosses a member band,
GSN should review the price within 30 to 90 days.
```

## 7. Standard Shops, Extra Shops, And VAULT

The official shop structure should be:

| Shop Category | Quantity | Pricing Rule |
|---|---:|---|
| Standard shops | 6 | Included in suitable Community Domain packages. |
| Extra standard shops | Up to 4 | Paid add-on. |
| VAULT shops | Separate from standard free capacity | Paid private-shop feature linked to payment/access control. |
| Beyond normal limits | Custom | Requires GSN review and approval. |

Standard shops should officially reduce to 6 included shops.

Extra shops should be paid for because a customer that already has 6 included shops and wants more is asking for added capacity and added business value.

Working pilot range for extra shops:

| Extra Shop Stage | Monthly Price Per Extra Shop |
|---|---:|
| Early pilot / adoption support | GBP 1 to GBP 2 |
| Standard future range | GBP 3 to GBP 5 |
| High-value commercial use | GBP 5 to GBP 10 |

During early adoption, GBP 1 to GBP 2 per extra shop may help encourage use. However, GSN should not permanently lock itself into a price that cannot cover traffic, storage, support, or commercial value.

## 8. VAULT Shop Rule

VAULT is not voting. VAULT is a private locked shop.

A VAULT shop is a shop where the merchandise or content is not openly visible. Access is controlled through a link or payment route sent by the shop owner.

Because VAULT provides privacy, exclusivity, and controlled commercial access, it should not be free.

The VAULT rule should be:

```text
VAULT is a paid private-shop capability.
It should be linked to payment/access control and not counted as part of the free 6 standard shops.
```

Possible VAULT payment routes:

- monthly VAULT access fee;
- per-VAULT-shop fee;
- link/payment activation fee;
- vendor-paid VAULT fee;
- sponsor-paid VAULT access for special cases;
- custom price for larger commercial use.

## 9. Verification Credit Model

Verification should be treated separately from the base Community Domain fee.

Verification may include:

- owner verification;
- admin verification;
- member ID verification;
- passport verification;
- student/staff verification;
- vendor verification;
- shop verification;
- institutional verification;
- re-verification.

The working model is Verification Credits.

| Credit Route | Who Pays | Example |
|---|---|---|
| Member-paid | Individual member | A member pays for their own ID verification. |
| Organization-paid | Organization buys credits | A church buys 100 credits for members. |
| Sponsor-paid | Sponsor funds credits | A donor pays for school verification. |
| Charity-paid | Charity supports a vulnerable group | A charity buys credits for a rural group. |
| Vendor-paid | Vendor/shop owner pays | A vendor pays for shop verification. |
| Bulk institutional | Institution buys large bundle | A university buys verification credits at scale. |

This model keeps the base fee affordable and makes verification sustainable.

## 10. Payment Routes And Adjustments

Payment route should affect the final price.

| Payment Route | Pricing Effect |
|---|---|
| Monthly self-pay | Standard price. |
| Annual self-pay | Discount may apply. |
| Multi-year commitment | Stronger discount may apply. |
| Direct debit | Preferred route; may receive small discount. |
| Member-paid services | Reduces organization burden. |
| Sponsor-paid | Sponsor package and reporting logic applies. |
| Charity/grant-funded | Requires accountability and outcome reporting. |
| Third-party-paid | May require routing/admin cost. |
| Custom institutional payment | Contract pricing. |

Discounts should not be random. They should be tied to affordability, social value, annual payment, direct debit, long-term commitment, strategic pilot value, member-paid replacement revenue, or sponsor/grant support.

## 11. Sponsor And Grant Route

GSN should open its doors to grants, sponsors, charities, NGOs, donors, diaspora groups, and social-impact organizations.

This should become a formal function, such as GSN Impact Partnerships or GSN Sponsor Bridge.

Sponsors can pay for:

- Community Domain fees;
- verification credits;
- shops;
- VAULT access;
- onboarding;
- training;
- annual support;
- school/community access;
- vulnerable group support;
- digital organization packages.

GSN should prepare sponsor-ready profiles showing:

- who the community is;
- why they need GSN;
- what they cannot afford;
- what the sponsor will pay for;
- expected outcomes;
- reporting schedule;
- community contribution;
- verification status;
- risk level.

This allows GSN to serve poor communities without carrying the entire cost alone.

## 12. Pricing Formula

The working formula is:

```text
Final Customer Cost =
Community Domain Base Price
+ Member Band Adjustment
+ Extra Shop Fees
+ VAULT Fees
+ Verification Credits
+ Premium Support / Managed Onboarding
+ Storage or Usage Cost
+ Payment Routing / Admin Cost
- Annual Payment Discount
- Direct Debit Discount
- Multi-Year Discount
- Sponsor / Charity / Grant Contribution
- Strategic Pilot Discount
```

For weak communities:

```text
Organization Cost can be reduced by:
member-paid verification
member-paid shops
sponsor-paid domain fees
charity-funded verification credits
grant support
GSN strategic subsidy
```

## 13. Scenario Outputs

After discovery, GSN should generate a structured output like this:

```text
Customer:
Classification:
Region:
Member band:
Base Community Domain:
Included features:
Paid add-ons:
Verification model:
Shop/VAULT model:
Payment route:
Discount/sponsor logic:
Recommended monthly cost:
Recommended annual cost:
Review trigger:
Break-even note:
```

This output should be saved with the customer record so staff understand why a price was recommended.

## 14. Example Scenario: Weak Community

| Field | Recommendation |
|---|---|
| Type | Low-income community organization. |
| Member count | 40-80. |
| Ability to pay | Low. |
| Community Domain | GBP 0 to GBP 5. |
| Shops | 6 standard shops if package allows; extra shops paid. |
| VAULT | Paid only if needed. |
| Verification | Member-paid or sponsor-paid credits. |
| Sponsor route | Strongly recommended. |
| Review | 6 months or when activity grows. |

This group should not be excluded, but GSN must identify how the cost will be covered.

## 15. Example Scenario: School Or Light Education Group

| Field | Recommendation |
|---|---|
| Type | School, student group, education association. |
| Member count | 50-300. |
| Community Domain | GBP 5 to GBP 10 for low-income regions; higher if stronger. |
| Shops | 6 standard shops where relevant. |
| VAULT | Paid private feature. |
| Verification | Student/staff verification credits, ideally bulk or sponsor-funded. |
| Payment route | School-paid, sponsor-paid, or annual discounted. |
| Review | Termly or every 6 months. |

Education groups may need low entry cost, but verification and support should not be treated as unlimited free services.

## 16. Example Scenario: UK Faith Organization

| Field | Recommendation |
|---|---|
| Type | Faith organization/community domain. |
| Member count | 50-250 active members. |
| Community Domain | GBP 20 to GBP 25. |
| Shops | 6 standard shops included where appropriate. |
| Extra shops | GBP 1 to GBP 2 each during pilot; later reviewed. |
| VAULT | Paid and linked to payment/private access. |
| Verification | Member-paid or church-bought credits. |
| Payment route | Monthly or annual direct debit. |
| Review | 3 to 6 months or when membership grows. |

The organization should not have to pay for every member's verification unless it chooses to. Members can pay directly or the organization can buy credits.

## 17. Example Scenario: Commercial Faith Organization

| Field | Recommendation |
|---|---|
| Type | Faith organization with commercial strength. |
| Member count | Often high. |
| Commercial indicators | Shops, media, events, schools, donations, vendor networks, paid services. |
| Community Domain | GBP 25 to GBP 30+ or custom. |
| Shops | Extra shops paid. |
| VAULT | Paid private commercial feature. |
| Verification | Member/vendor/organization credit model. |
| Payment route | Direct organization payment, annual, or custom. |
| Review | Frequent, especially if member count or shop activity grows. |

The important rule is that GSN should classify by real economic behavior, not by title.

## 18. Example Scenario: Corporate Or Institutional Customer

| Field | Recommendation |
|---|---|
| Type | Corporate body, university-wide customer, NGO, institution, multi-branch group. |
| Community Domain | Custom. |
| Member band | Often high or multi-branch. |
| Shops | Custom if commercial or multi-domain. |
| VAULT | Custom or premium. |
| Verification | Bulk credits or contract pricing. |
| Support | Managed support likely. |
| Payment route | Contract, annual, or multi-year. |
| Review | Contract review cycle. |

These customers should not be trapped inside the ordinary GBP 5 to GBP 30 self-service range.

## 19. Break-Even Model

GSN break-even depends on both revenue and operating cost.

Revenue sources:

- Community Domain fees;
- extra shop fees;
- VAULT fees;
- verification credit margin;
- sponsor/grant revenue;
- managed onboarding/support;
- institutional/custom contracts;
- annual or multi-year commitments.

Operating costs:

- hosting;
- storage;
- database;
- communication tools;
- payment processing;
- development maintenance;
- customer support;
- onboarding;
- verification handling;
- sponsor reporting;
- compliance/security reserve;
- admin staff;
- contingency.

Break-even formula:

```text
Break-Even =
Total Monthly Revenue
- Total Monthly Operating Cost
```

GSN breaks even when:

```text
Community Domain Revenue
+ Shop Revenue
+ VAULT Revenue
+ Verification Margin
+ Sponsor/Grant Revenue
+ Managed Support Revenue
+ Institutional Revenue
>= Monthly Operating Cost
```

## 20. Initial Scenario Revenue Tests

The following are working tests only. They should be updated when real operating cost and customer discovery data are known.

| Scenario | Example Revenue Logic |
|---|---|
| 10 standard communities | 10 x GBP 25 = GBP 250/month before add-ons. |
| 25 standard communities | 25 x GBP 25 = GBP 625/month before add-ons. |
| 50 standard communities | 50 x GBP 25 = GBP 1,250/month before add-ons. |
| 100 standard communities | 100 x GBP 25 = GBP 2,500/month before add-ons. |

These figures show why add-ons, verification credits, sponsorship, grants, shops, VAULT, and institutional customers matter. A low monthly Community Domain fee alone may not cover GSN's full operating cost.

## 21. Required Data Before Final Pricing

Before approving final costs, GSN should estimate:

- monthly infrastructure cost;
- monthly support/admin cost;
- average onboarding time per community;
- verification provider/manual verification cost;
- expected number of communities in pilot;
- expected active members per community;
- expected verification volume;
- expected shop and VAULT uptake;
- likely sponsor/grant revenue;
- payment processing fees;
- expected support burden by customer type;
- legal/compliance reserve;
- staff cost;
- contingency.

Without these numbers, GSN can approve a starting pricing architecture, but not a fully proven break-even model.

## 22. Recommended Next Build

The next practical build should be a GSN costing calculator.

It can begin as a spreadsheet with fields for:

- organization type;
- region;
- economic strength;
- active members;
- Community Domain band;
- extra shops;
- VAULT shops;
- verification credits;
- support level;
- payment route;
- sponsor/grant contribution;
- annual/direct debit discount;
- final monthly cost;
- final annual cost;
- review date.

Later, this can become part of the GSN customer discovery workflow.

## 23. Working Conclusion

The GSN costing model should begin with customer discovery, not blind pricing.

The background document explains why GSN costs money. This framework explains how to turn that reasoning into customer-specific pricing.

The strongest working model is:

- keep core entry affordable;
- include 6 standard shops where suitable;
- charge for extra shops;
- charge for VAULT as a private paid feature;
- separate verification into credits;
- let members pay for services where appropriate;
- create sponsor/grant routes for poor but valuable communities;
- classify commercial organizations by real economic behavior;
- review pricing as member count and usage grow;
- use customer discovery data to generate the final recommendation.

This framework should be reviewed by the founder first, then shared with Stella/Steliana for costing input before the next costing meeting.
