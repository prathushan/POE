
<script>
  let email = $state('');
  let password = $state('');
  let message = $state('');      // inline error / validation message
  let submitting = $state(false);

  async function login() {
    message = '';
    if (!email || !password) {
      message = 'Please enter both your username and password.';
      return;
    }

    submitting = true;
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });

      const data = await res.json();

      if (res.ok) {
        localStorage.setItem('admin', JSON.stringify(data.admin));
        window.location.href = '/admin/dashboard';
      } else {
        message = data.message || 'Incorrect username or password.';
      }

    } catch (err) {
      console.error(err);
      message = 'Login failed. Please try again.';
    } finally {
      submitting = false;
    }
  }
</script>
<svelte:head>
  <title>POE | Admin Login</title>
</svelte:head>
<div class="auth-wrapper">
  <div class="auth-card">

    <div class="auth-logo">POE</div>

    <h2>Admin Portal</h2>
    <p class="auth-sub">Sign in to review and manage filings.</p>

    <input
      placeholder="Enter admin username"
      bind:value={email}
      on:keydown={(e) => e.key === 'Enter' && login()}
      on:input={() => (message = '')}
    />

    <input
      type="password"
      placeholder="Enter password"
      bind:value={password}
      on:keydown={(e) => e.key === 'Enter' && login()}
      on:input={() => (message = '')}
    />

    {#if message}
      <p class="auth-error">{message}</p>
    {/if}

    <button class="btn-auth" on:click={login} disabled={submitting}>
      {submitting ? 'SIGNING IN…' : 'SIGN IN'}
    </button>

    <!-- <p class="hint">Use: admin / admin123</p> -->

  </div>
</div>

<style>
  .auth-wrapper {
    min-height: 100vh;
    display: flex;
    align-items: center;
    justify-content: center;
    background: #f3f1ec;
  }

  .auth-card {
    width: 400px;
    padding: 40px;
    background: white;
    border-radius: 10px;
    text-align: center;
    box-shadow: 0 10px 30px rgba(0,0,0,0.1);
  }

  .auth-logo {
    width: 70px;
    height: 70px;
    border-radius: 50%;
    border: 3px solid #d4af37;
    margin: 0 auto 20px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: bold;
    color: #1f3b5b;
  }

  h2 {
    margin-bottom: 5px;
    color: #1f3b5b;
  }

  .auth-sub {
    font-size: 14px;
    margin-bottom: 20px;
    color: #666;
  }

  input {
    width: 100%;
    padding: 12px;
    margin-bottom: 15px;
    border: 1px solid #ddd;
    border-radius: 6px;
  }

  .auth-error {
    color: #b3261e;
    font-size: 13px;
    margin: 0 0 15px;
    text-align: left;
  }

  .btn-auth {
    width: 100%;
    padding: 12px;
    background: #1f3b5b;
    color: white;
    border: none;
    border-radius: 6px;
    font-weight: bold;
    cursor: pointer;
  }
  .btn-auth:disabled { opacity: 0.6; cursor: default; }

  .hint {
    margin-top: 15px;
    font-size: 12px;
    color: #999;
  }
</style>