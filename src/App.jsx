
import React, { useMemo, useState } from 'react';

const initialAccounts = [
  { id: 1, name: 'Meta', parentAccount: '', country: 'USA', industry: 'Technology', revenue: 100000000, employees: 70000, region: 'North America', territory: 'US Enterprise', gtmGroupOwner: 'Sarah', accountType: 'Customer', owner: 'John', status: 'Active' },
  { id: 2, name: 'Facebook', parentAccount: 'Meta', country: 'USA', industry: 'Technology', revenue: 50000000, employees: 20000, region: 'North America', territory: 'US Enterprise', gtmGroupOwner: 'Sarah', accountType: 'Customer', owner: 'John', status: 'Active' },
  { id: 3, name: 'Instagram', parentAccount: 'Meta', country: 'USA', industry: 'Technology', revenue: 30000000, employees: 10000, region: 'North America', territory: 'US Enterprise', gtmGroupOwner: 'Sarah', accountType: 'Customer', owner: 'John', status: 'Active' },
  { id: 4, name: 'WhatsApp', parentAccount: 'Meta', country: 'USA', industry: 'Technology', revenue: 20000000, employees: 5000, region: 'North America', territory: 'US Enterprise', gtmGroupOwner: 'Sarah', accountType: 'Customer', owner: 'John', status: 'Active' },
  { id: 5, name: 'Meta', parentAccount: '', country: 'UK', industry: 'Technology', revenue: 40000000, employees: 15000, region: 'EMEA', territory: 'UK Enterprise', gtmGroupOwner: 'Mike', accountType: 'Customer', owner: 'Sarah', status: 'Active' },
  { id: 6, name: 'Facebook UK', parentAccount: 'Meta', country: 'UK', industry: 'Technology', revenue: 15000000, employees: 5000, region: 'EMEA', territory: 'UK Enterprise', gtmGroupOwner: 'Mike', accountType: 'Customer', owner: 'Sarah', status: 'Active' },
  { id: 7, name: 'Google', parentAccount: '', country: 'USA', industry: 'Technology', revenue: 80000000, employees: 150000, region: 'North America', territory: 'US Enterprise West', gtmGroupOwner: 'John', accountType: 'Customer', owner: 'John', status: 'Active' },
  { id: 8, name: 'Google India', parentAccount: 'Google', country: 'USA', industry: 'Technology', revenue: 10000000, employees: 5000, region: 'North America', territory: 'US Enterprise West', gtmGroupOwner: 'John', accountType: 'Customer', owner: 'John', status: 'Active' },
  { id: 9, name: 'Acme Technologies', parentAccount: '', country: 'India', industry: 'Technology', revenue: 2500000, employees: 1200, region: 'APAC', territory: 'India Enterprise', gtmGroupOwner: 'Sarah', accountType: 'Customer', owner: 'John', status: 'Active' },
  { id: 10, name: 'Acme India Services', parentAccount: 'Acme Technologies', country: 'India', industry: 'Technology', revenue: 1000000, employees: 500, region: 'APAC', territory: 'India Enterprise', gtmGroupOwner: 'Sarah', accountType: 'Customer', owner: 'John', status: 'Active' },
  { id: 11, name: 'Retail Connect', parentAccount: '', country: 'India', industry: 'Retail', revenue: 400000, employees: 150, region: 'APAC', territory: 'India SMB', gtmGroupOwner: 'John', accountType: 'Partner', owner: 'Unassigned', status: 'Unassigned' }
];

const money = value =>
  '$' + Number(value || 0).toLocaleString('en-US');

const getSegment = revenue => {
  if (revenue >= 2000000) return 'Enterprise';
  if (revenue >= 750000) return 'Mid-Market';
  return 'SMB';
};

const normalize = value => String(value || '').trim().toLowerCase();

function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const next = text[i + 1];

    if (char === '"' && quoted && next === '"') {
      field += '"';
      i++;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === ',' && !quoted) {
      row.push(field.trim());
      field = '';
    } else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && next === '\n') i++;
      row.push(field.trim());
      if (row.some(value => value !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += char;
    }
  }

  row.push(field.trim());
  if (row.some(value => value !== '')) rows.push(row);

  return rows;
}

function resolveHierarchy(accounts) {
  const index = new Map();

  accounts.forEach(account => {
    const key = `${normalize(account.country)}|${normalize(account.name)}`;
    if (!index.has(key)) index.set(key, []);
    index.get(key).push(account);
  });

  const results = accounts.map(account => {
    const visited = new Set();
    let current = account;
    let root = account;
    let issue = '';

    while (current.parentAccount) {
      const currentKey = String(current.id);

      if (visited.has(currentKey)) {
        issue = 'Circular parent relationship';
        break;
      }

      visited.add(currentKey);

      const parentKey =
        `${normalize(current.country)}|${normalize(current.parentAccount)}`;

      const parents = index.get(parentKey) || [];

      if (parents.length > 1) {
        issue = 'Ambiguous parent account';
        break;
      }

      if (parents.length === 0) {
        const otherCountryMatches = accounts.filter(
          a => normalize(a.name) === normalize(current.parentAccount)
        );

        issue = otherCountryMatches.length
          ? 'Parent exists in a different country'
          : 'Parent account not found';
        break;
      }

      current = parents[0];
      root = current;
    }

    if (!issue && root.parentAccount) {
      issue = 'Unable to resolve ultimate parent';
    }

    return {
      ...account,
      gtmGroup: issue ? 'Unresolved' : root.name,
      ultimateParent: issue ? '' : root.name,
      groupKey: issue
        ? ''
        : `${normalize(account.country)}|${normalize(root.name)}`,
      hierarchyIssue: issue
    };
  });

  return results;
}

export default function App() {
  const [accounts, setAccounts] = useState(initialAccounts);
  const [activeTab, setActiveTab] = useState('Overview');
  const [search, setSearch] = useState('');
  const [region, setRegion] = useState('All');
  const [country, setCountry] = useState('All');
  const [segment, setSegment] = useState('All');
  const [message, setMessage] = useState('');

  const resolvedAccounts = useMemo(
    () => resolveHierarchy(accounts),
    [accounts]
  );

  const duplicates = useMemo(() => {
    const seen = new Set();

    return accounts.filter(account => {
      const key =
        `${normalize(account.country)}|${normalize(account.name)}`;

      if (seen.has(key)) return true;
      seen.add(key);
      return false;
    });
  }, [accounts]);

  const hierarchyIssues = resolvedAccounts.filter(
    account => account.hierarchyIssue
  );

  const filtered = resolvedAccounts.filter(account =>
    account.name.toLowerCase().includes(search.toLowerCase()) &&
    (region === 'All' || account.region === region) &&
    (country === 'All' || account.country === country) &&
    (segment === 'All' || getSegment(account.revenue) === segment)
  );

  const totalRevenue = accounts.reduce(
    (sum, account) => sum + Number(account.revenue || 0),
    0
  );

  const assigned = accounts.filter(
    account => account.owner !== 'Unassigned'
  ).length;

  const groupCount = new Set(
    resolvedAccounts
      .filter(a => a.groupKey)
      .map(a => a.groupKey)
  ).size;

  const styles = {
    app: {
      display: 'flex',
      minHeight: '100vh',
      background: '#f5f7fb',
      color: '#172033',
      fontFamily: 'Inter, Arial, sans-serif'
    },
    sidebar: {
      width: 245,
      background: '#101b35',
      color: '#fff',
      padding: 25,
      flexShrink: 0
    },
    logo: {
      fontSize: 19,
      fontWeight: 800,
      marginBottom: 45
    },
    nav: {
      display: 'block',
      width: '100%',
      padding: '13px 15px',
      border: 0,
      borderRadius: 8,
      textAlign: 'left',
      marginBottom: 7,
      color: '#c1cce0',
      background: 'transparent',
      cursor: 'pointer'
    },
    main: {
      flex: 1,
      minWidth: 0,
      padding: 32
    },
    heading: {
      fontSize: 27,
      fontWeight: 800,
      marginBottom: 8
    },
    muted: {
      color: '#77839a',
      fontSize: 13
    },
    grid: {
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))',
      gap: 18,
      margin: '25px 0'
    },
    card: {
      background: '#fff',
      border: '1px solid #e8ecf3',
      borderRadius: 12,
      padding: 22
    },
    metric: {
      fontSize: 27,
      fontWeight: 800,
      marginTop: 12
    },
    button: {
      padding: '11px 16px',
      border: 0,
      borderRadius: 8,
      background: '#315eea',
      color: 'white',
      fontWeight: 600,
      cursor: 'pointer'
    },
    input: {
      padding: 11,
      border: '1px solid #dce2ec',
      borderRadius: 8,
      background: '#fff',
      minWidth: 150
    },
    table: {
      width: '100%',
      borderCollapse: 'collapse',
      fontSize: 13
    },
    th: {
      textAlign: 'left',
      padding: 14,
      color: '#758198',
      borderBottom: '1px solid #e9edf4',
      whiteSpace: 'nowrap'
    },
    td: {
      padding: 14,
      borderBottom: '1px solid #eef1f5',
      whiteSpace: 'nowrap'
    }
  };

  function uploadFile(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();

    reader.onload = e => {
      try {
        const rows = parseCSV(e.target.result);

        if (rows.length < 2) {
          throw new Error('CSV must contain headers and account rows.');
        }

        const headers = rows[0].map(x => normalize(x));

        const getValue = (values, ...names) => {
          const index = headers.findIndex(h =>
            names.includes(h)
          );
          return index >= 0 ? values[index]?.trim() || '' : '';
        };

        const imported = rows.slice(1).map((values, index) => ({
          id: Date.now() + index,
          name: getValue(values, 'account name', 'name'),
          parentAccount: getValue(
            values,
            'parent account',
            'parent account name',
            'ultimate parent'
          ),
          country: getValue(values, 'country') || 'Unassigned',
          industry: getValue(values, 'industry') || 'Other',
          revenue: Number(
            getValue(values, 'revenue').replace(/[$,]/g, '')
          ) || 0,
          employees: Number(
            getValue(values, 'employees').replace(/,/g, '')
          ) || 0,
          region: getValue(values, 'region') || 'Unassigned',
          territory: getValue(values, 'territory'),
          gtmGroupOwner: getValue(
            values,
            'gtm group owner',
            'gtmgroupowner'
          ),
          accountType: getValue(
            values,
            'account type',
            'accounttype'
          ),
          owner: getValue(values, 'account owner', 'owner') || 'Unassigned',
          status: 'Active'
        })).filter(a => a.name);

        if (!imported.length) {
          throw new Error('No valid account rows found.');
        }

        setAccounts(imported);
        setMessage(
          `Successfully imported ${imported.length} accounts. GTM Groups will be calculated from parent hierarchy and country.`
        );
      } catch (error) {
        setMessage('Import failed: ' + error.message);
      }
    };

    reader.readAsText(file);
    event.target.value = '';
  }

  function assignTerritories() {
    const owners = ['John', 'Sarah', 'Mike'];

    setAccounts(previous => previous.map((account, index) => ({
      ...account,
      owner: account.owner === 'Unassigned'
        ? owners[index % owners.length]
        : account.owner
    })));

    setMessage('Unassigned accounts have been distributed.');
  }

  const navItems = [
    'Overview',
    'Accounts',
    'GTM Hierarchy',
    'Segmentation',
    'Territory Planning',
    'Data Quality'
  ];

  return (
    <div style={styles.app}>
      <aside style={styles.sidebar}>
        <div style={styles.logo}>◈ GTM INTELLIGENCE</div>

        <div style={{ fontSize: 10, color: '#8191ad', marginBottom: 14 }}>
          WORKSPACE
        </div>

        {navItems.map(item => (
          <button
            key={item}
            style={{
              ...styles.nav,
              ...(activeTab === item
                ? { background: '#293b60', color: '#fff' }
                : {})
            }}
            onClick={() => setActiveTab(item)}
          >
            {item === 'Overview' ? '▦' :
              item === 'Accounts' ? '◉' :
              item === 'GTM Hierarchy' ? '⌘' :
              item === 'Segmentation' ? '◫' :
              item === 'Territory Planning' ? '◎' : '◇'}
            &nbsp; {item}
          </button>
        ))}

        <div style={{ marginTop: 60, fontSize: 11, color: '#8191ad' }}>
          GTM TERRITORY VALIDATOR
          <br /><br />
          Version 2.0 · Hierarchy Demo
        </div>
      </aside>

      <main style={styles.main}>
        <header style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 15
        }}>
          <div>
            <div style={styles.heading}>{activeTab}</div>
            <div style={styles.muted}>
              Country-specific corporate hierarchy and GTM alignment
            </div>
          </div>

          <label style={styles.button}>
            + Import CRM CSV
            <input
              type="file"
              accept=".csv"
              onChange={uploadFile}
              hidden
            />
          </label>
        </header>

        {message && (
          <div style={{ ...styles.card, marginTop: 18, color: '#176b47' }}>
            {message}
            <button
              onClick={() => setMessage('')}
              style={{
                float: 'right',
                border: 0,
                background: 'none',
                cursor: 'pointer'
              }}
            >
              ✕
            </button>
          </div>
        )}

        {activeTab === 'Overview' && (
          <>
            <section style={styles.grid}>
              {[
                ['Total Accounts', accounts.length],
                ['Total Revenue', money(totalRevenue)],
                ['Assigned Accounts', assigned],
                ['GTM Groups', groupCount],
                ['Hierarchy Issues', hierarchyIssues.length]
              ].map(([label, value]) => (
                <div style={styles.card} key={label}>
                  <div style={styles.muted}>{label}</div>
                  <div style={styles.metric}>{value}</div>
                </div>
              ))}
            </section>

            <section style={{ ...styles.card, marginBottom: 20 }}>
              <h3>GTM Health Snapshot</h3>
              <p style={{ ...styles.muted, marginTop: 8 }}>
                Account ownership coverage
              </p>

              <div style={{
                height: 10,
                background: '#edf0f5',
                borderRadius: 10,
                marginTop: 15
              }}>
                <div style={{
                  height: 10,
                  width: `${accounts.length ? assigned / accounts.length * 100 : 0}%`,
                  background: '#315eea',
                  borderRadius: 10
                }} />
              </div>

              <p style={{ marginTop: 10, fontSize: 13 }}>
                {accounts.length
                  ? Math.round(assigned / accounts.length * 100)
                  : 0}% of accounts assigned
              </p>
            </section>

            <section style={styles.card}>
              <h3>GTM Group Logic</h3>
              <p style={{ ...styles.muted, marginTop: 12 }}>
                GTM Groups are automatically calculated using the ultimate parent account and country.
              </p>
              <div style={{ marginTop: 18 }}>
                <button
                  style={styles.button}
                  onClick={() => setActiveTab('GTM Hierarchy')}
                >
                  View Corporate Hierarchy
                </button>
              </div>
            </section>

            <section style={{ ...styles.card, marginTop: 20 }}>
              <h3>Quick Actions</h3>
              <div style={{
                display: 'flex',
                gap: 12,
                flexWrap: 'wrap',
                marginTop: 18
              }}>
                <button style={styles.button} onClick={() => setActiveTab('Accounts')}>
                  View Accounts
                </button>
                <button style={styles.button} onClick={() => setActiveTab('Segmentation')}>
                  Explore Segments
                </button>
                <button style={styles.button} onClick={() => setActiveTab('Territory Planning')}>
                  Plan Territories
                </button>
              </div>
            </section>
          </>
        )}

        {activeTab === 'Accounts' && (
          <>
            <div style={{
              display: 'flex',
              gap: 10,
              flexWrap: 'wrap',
              margin: '24px 0'
            }}>
              <input
                style={styles.input}
                placeholder="Search accounts..."
                value={search}
                onChange={e => setSearch(e.target.value)}
              />

              <select
                style={styles.input}
                value={country}
                onChange={e => setCountry(e.target.value)}
              >
                <option>All</option>
                {[...new Set(accounts.map(a => a.country))].map(c =>
                  <option key={c}>{c}</option>
                )}
              </select>

              <select
                style={styles.input}
                value={region}
                onChange={e => setRegion(e.target.value)}
              >
                <option>All</option>
                {[...new Set(accounts.map(a => a.region))].map(r =>
                  <option key={r}>{r}</option>
                )}
              </select>

              <select
                style={styles.input}
                value={segment}
                onChange={e => setSegment(e.target.value)}
              >
                <option>All</option>
                <option>Enterprise</option>
                <option>Mid-Market</option>
                <option>SMB</option>
              </select>
            </div>

            <div style={{ ...styles.card, overflowX: 'auto' }}>
              <h3 style={{ marginBottom: 18 }}>CRM Account Directory</h3>

              <table style={styles.table}>
                <thead>
                  <tr>
                    {[
                      'Account',
                      'Parent Account',
                      'Country',
                      'Industry',
                      'Revenue',
                      'Employees',
                      'Region',
                      'Territory',
                      'GTM Group',
                      'GTM Group Key',
                      'GTM Group Owner',
                      'Account Type',
                      'Account Owner',
                      'Segment'
                    ].map(x => (
                      <th style={styles.th} key={x}>{x}</th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {filtered.map(a => (
                    <tr key={a.id}>
                      <td style={styles.td}><b>{a.name}</b></td>
                      <td style={styles.td}>{a.parentAccount || '—'}</td>
                      <td style={styles.td}>{a.country}</td>
                      <td style={styles.td}>{a.industry}</td>
                      <td style={styles.td}>{money(a.revenue)}</td>
                      <td style={styles.td}>{a.employees}</td>
                      <td style={styles.td}>{a.region}</td>
                     <td style={styles.td}>{a.territory || '—'}</td>
<td style={styles.td}>
  <b style={{ color: a.hierarchyIssue ? '#c0392b' : '#176b47' }}>
    {a.gtmGroup}
  </b>
</td>
<td style={styles.td}>
  {a.groupKey
    ? `${a.country} | ${a.gtmGroup}`
    : 'Unresolved'}
</td>
<td style={styles.td}>{a.gtmGroupOwner || '—'}</td>
                      
                      
                      <td style={styles.td}>{a.accountType || '—'}</td>
                      <td style={styles.td}>{a.owner}</td>
                      <td style={styles.td}>{getSegment(a.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {!filtered.length && <p>No matching accounts found.</p>}
            </div>
          </>
        )}

        {activeTab === 'GTM Hierarchy' && (
          <>
            <section style={styles.grid}>
              <div style={styles.card}>
                <div style={styles.muted}>Country-specific GTM Groups</div>
                <div style={styles.metric}>{groupCount}</div>
              </div>
              <div style={styles.card}>
                <div style={styles.muted}>Hierarchy Issues</div>
                <div style={styles.metric}>{hierarchyIssues.length}</div>
              </div>
            </section>

            {resolvedAccounts
              .filter(a => !a.hierarchyIssue && !a.parentAccount)
              .map(root => {
                const children = resolvedAccounts.filter(
                  a => a.groupKey === root.groupKey && a.id !== root.id
                );

                return (
                  <section key={root.id} style={{
                    ...styles.card,
                    marginBottom: 18
                  }}>
                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: 10
                    }}>
                      <div>
                        <h3>{root.name}</h3>
                        <p style={styles.muted}>
                          Ultimate Parent Account · {root.country}
                        </p>
                      </div>
                      <span style={{
                        background: '#e7f5ed',
                        color: '#176b47',
                        borderRadius: 20,
                        padding: '7px 12px',
                        fontSize: 12,
                        height: 'fit-content'
                      }}>
                        GTM Group: {root.gtmGroup}
                      </span>
                    </div>

                    <div style={{
                      marginTop: 18,
                      borderLeft: '2px solid #dce3ef',
                      paddingLeft: 18
                    }}>
                      <p style={{ fontSize: 13, fontWeight: 700 }}>
                        {root.name} (Parent Account)
                      </p>

                      {children.map(child => (
                        <div key={child.id} style={{
                          padding: '12px 15px',
                          marginTop: 10,
                          background: '#f5f7fb',
                          borderRadius: 8,
                          fontSize: 13
                        }}>
                          <b>{child.name}</b>
                          <span style={{ color: '#77839a' }}>
                            {' '} · Parent: {child.parentAccount}
                            {' '} · {child.country}
                          </span>
                        </div>
                      ))}

                      {!children.length && (
                        <p style={styles.muted}>No child accounts.</p>
                      )}
                    </div>
                  </section>
                );
              })}

            {hierarchyIssues.length > 0 && (
              <section style={styles.card}>
                <h3 style={{ color: '#c0392b' }}>Unresolved Hierarchies</h3>
                {hierarchyIssues.map(a => (
                  <p key={a.id} style={{
                    padding: 12,
                    borderBottom: '1px solid #eee',
                    fontSize: 13
                  }}>
                    <b>{a.name}</b> ({a.country}) — {a.hierarchyIssue}
                  </p>
                ))}
              </section>
            )}
          </>
        )}

        {activeTab === 'Segmentation' && (
          <>
            <section style={styles.grid}>
              {['Enterprise', 'Mid-Market', 'SMB'].map(name => {
                const list = accounts.filter(
                  a => getSegment(a.revenue) === name
                );

                return (
                  <div style={styles.card} key={name}>
                    <div style={styles.muted}>{name}</div>
                    <div style={styles.metric}>{list.length}</div>
                    <p style={styles.muted}>Accounts</p>
                    <p style={{ marginTop: 12, fontWeight: 700 }}>
                      {money(list.reduce((s, a) => s + a.revenue, 0))}
                    </p>
                    <p style={styles.muted}>Combined revenue</p>
                  </div>
                );
              })}
            </section>

            <div style={styles.card}>
              <h3>Segmentation Rules</h3>
              <p style={{ marginTop: 14 }}>Enterprise: Annual revenue ≥ $2M</p>
              <p style={{ marginTop: 10 }}>Mid-Market: Annual revenue ≥ $750K and below $2M</p>
              <p style={{ marginTop: 10 }}>SMB: Annual revenue below $750K</p>
            </div>
          </>
        )}

        {activeTab === 'Territory Planning' && (
          <>
            <div style={{ ...styles.card, margin: '25px 0' }}>
              <h3>Territory Assignment</h3>
              <p style={{ ...styles.muted, marginTop: 10 }}>
                Distribute currently unassigned accounts across demo territory owners.
              </p>
              <button
                style={{ ...styles.button, marginTop: 18 }}
                onClick={assignTerritories}
              >
                Auto-assign Unassigned Accounts
              </button>
            </div>

            <div style={styles.card}>
              <h3>Owner Distribution</h3>

              {['John', 'Sarah', 'Mike', 'Unassigned'].map(owner => {
                const list = accounts.filter(a => a.owner === owner);

                return (
                  <div key={owner} style={{
                    padding: '15px 0',
                    borderBottom: '1px solid #eee',
                    display: 'flex',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 8
                  }}>
                    <span>{owner}</span>
                    <b>
                      {list.length} accounts · {money(
                        list.reduce((s, a) => s + a.revenue, 0)
                      )}
                    </b>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {activeTab === 'Data Quality' && (
          <>
            <section style={styles.grid}>
              <div style={styles.card}>
                <div style={styles.muted}>Potential Duplicates</div>
                <div style={styles.metric}>{duplicates.length}</div>
              </div>

              <div style={styles.card}>
                <div style={styles.muted}>Unassigned Accounts</div>
                <div style={styles.metric}>
                  {accounts.filter(a => a.owner === 'Unassigned').length}
                </div>
              </div>

              <div style={styles.card}>
                <div style={styles.muted}>Hierarchy Issues</div>
                <div style={styles.metric}>{hierarchyIssues.length}</div>
              </div>
            </section>

            <div style={{ ...styles.card, marginBottom: 20 }}>
              <h3>Hierarchy Validation</h3>
              {hierarchyIssues.length
                ? hierarchyIssues.map(a => (
                  <p key={a.id} style={{
                    padding: 12,
                    borderBottom: '1px solid #eee',
                    color: '#c0392b'
                  }}>
                    {a.name} ({a.country}) — {a.hierarchyIssue}
                  </p>
                ))
                : <p style={{ marginTop: 15, color: '#176b47' }}>
                    All parent-child relationships are resolved.
                  </p>
              }
            </div>

            <div style={styles.card}>
              <h3>Duplicate Account Review</h3>
              {duplicates.length
                ? duplicates.map(a => (
                  <p key={a.id} style={{
                    padding: 12,
                    borderBottom: '1px solid #eee'
                  }}>
                    {a.name} — {a.country}
                  </p>
                ))
                : <p style={{ marginTop: 15 }}>
                    No duplicate accounts detected.
                  </p>
              }
            </div>
          </>
        )}
      </main>
    </div>
  );
}
