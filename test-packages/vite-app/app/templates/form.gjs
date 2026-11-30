const name = 'Ada';
const notes = 'Line one';
const isPicked = (color) => color === 'green';

<template>
  <h1>Form</h1>
  <form>
    <input id="name" value={{name}} />
    <input id="agree" type="checkbox" checked={{true}} />
    <input id="skip" type="checkbox" checked={{false}} />
    <textarea id="notes" value={{notes}}></textarea>
    <select id="color">
      <option value="red" selected={{isPicked "red"}}>Red</option>
      <option value="green" selected={{isPicked "green"}}>Green</option>
    </select>
  </form>
</template>
